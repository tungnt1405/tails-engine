import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  SPEC_TYPES,
  detectJsonSpecType,
  extractCollectionReqId,
  readJsonFromFile,
  resolveSelectorIndex,
  validateSpecData
} from './utils/jsonSpecHelpers.mjs';

export function inspectJsonSpec(data, options = {}) {
  const specType = detectJsonSpecType(data, options.type || '');
  let valid = true;
  let validationError = null;
  let warnings = [];

  try {
    const check = validateSpecData(data, specType);
    warnings = check.warnings || [];
  } catch (error) {
    valid = false;
    validationError = error.message;
  }

  let content;
  if (specType === 'testcase-spec') {
    content = inspectTestCaseSpec(data, options);
  } else if (specType === 'postman-spec') {
    content = inspectPostmanSpec(data, options);
  } else if (specType === 'postman-collection') {
    content = inspectPostmanCollection(data, options);
  } else {
    content = inspectPostmanEnvironment(data, options);
  }

  return {
    type: specType,
    valid,
    ...(validationError ? { validationError } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
    ...content
  };
}

function inspectTestCaseSpec(data, options) {
  const metadata = {
    projectName: data.projectName || '',
    projectManager: data.projectManager || '',
    testLevel: data.testLevel || '',
    testEnvironment: data.testEnvironment || '',
    tester: data.creator || data.tester || '',
    reviewer: data.reviewer || '',
    approver: data.approver || '',
    changeHistoryCount: Array.isArray(data.changeHistory) ? data.changeHistory.length : 0
  };

  if (options.section === 'metadata') {
    return { metadata };
  }
  if (options.section === 'changeHistory') {
    return {
      metadata,
      changeHistory: (data.changeHistory || []).map((item, index) => ({
        index,
        ...(options.full ? { data: item } : { version: item.version || '', effectiveDate: item.effectiveDate || '', description: item.description || '' })
      }))
    };
  }

  const allSheets = Array.isArray(data.sheets) ? data.sheets : [];
  const targetIndices = options.sheet !== undefined && options.sheet !== ''
    ? [resolveSelectorIndex(allSheets, options.sheet, 'sheet')]
    : allSheets.map((_, idx) => idx);

  const sectionFilter = options.section ? [options.section] : ['guiCases', 'functionCases', 'apiCases'];

  const sheets = targetIndices.map((sheetIndex) => {
    const sheet = allSheets[sheetIndex] || {};
    const sheetSummary = {
      sheetIndex,
      sheetName: sheet.sheetName || `Sheet${sheetIndex + 1}`,
      sheetType: sheet.sheetType || (Array.isArray(sheet.apiCases) && sheet.apiCases.length > 0 ? 'api' : 'ui'),
      moduleName: sheet.moduleName || ''
    };

    for (const sectionName of sectionFilter) {
      if (!['guiCases', 'functionCases', 'apiCases'].includes(sectionName)) continue;
      const list = Array.isArray(sheet[sectionName]) ? sheet[sectionName] : [];
      if (list.length === 0 && !options.section) continue;

      let entries = list.map((item, index) => summarizeTestCaseItem(item, index, sectionName, options.full));
      if (options.reqId) {
        const target = String(options.reqId).trim().toLowerCase();
        entries = entries.filter((entry) => String(entry.reqId || '').trim().toLowerCase() === target);
      }
      if (options.index !== undefined) {
        entries = entries.filter((entry) => entry.index === options.index);
      }
      sheetSummary[sectionName] = entries;
    }

    return sheetSummary;
  });

  return { metadata, totalSheets: allSheets.length, sheets };
}

function summarizeTestCaseItem(item, index, sectionName, full) {
  if (full) {
    return { index, ...(item?.reqId ? { reqId: item.reqId } : {}), data: item };
  }
  if (sectionName === 'apiCases') {
    return {
      index,
      reqId: item?.reqId || '',
      type: item?.type || '',
      description: truncateText(item?.description || '', 100)
    };
  }
  return {
    index,
    bigItem: item?.bigItem || '',
    mediumItem: item?.mediumItem || '',
    testCaseType: item?.testCaseType || '',
    priority: item?.priority || '',
    testObject: truncateText(item?.testObject || '', 100)
  };
}

function inspectPostmanSpec(data, options) {
  const metadata = {
    slug: data.slug || '',
    collectionName: data.collectionName || '',
    authType: data.authType || 'none',
    environmentName: data.environment?.name || '',
    baseUrl: data.environment?.baseUrl || ''
  };

  if (options.section === 'metadata') {
    return { metadata };
  }

  const envVars = Array.isArray(data.environment?.variables) ? data.environment.variables : [];
  const variables = envVars
    .map((v, index) => ({
      index,
      key: v?.key || '',
      value: v?.type === 'secret' ? '***' : (v?.value ?? ''),
      type: v?.type || 'default',
      ...(options.full ? { data: v } : {})
    }))
    .filter((v) => !options.key || v.key.toLowerCase() === String(options.key).trim().toLowerCase())
    .filter((v) => options.index === undefined || options.section !== 'variables' || v.index === options.index);

  if (options.section === 'variables' || options.section === 'environment') {
    return { metadata, variables };
  }

  const allFolders = Array.isArray(data.folders) ? data.folders : [];
  const folderIndices = options.folder !== undefined && options.folder !== ''
    ? [resolveSelectorIndex(allFolders, options.folder, 'folder')]
    : allFolders.map((_, idx) => idx);

  const folders = folderIndices.map((folderIndex) => {
    const folder = allFolders[folderIndex] || {};
    const reqs = Array.isArray(folder.requests) ? folder.requests : [];
    let requests = reqs.map((req, index) => ({
      index,
      reqId: req?.reqId || '',
      name: req?.name || '',
      method: req?.method || 'GET',
      path: req?.path || req?.url || '',
      expectedStatus: req?.expectedStatus ?? null,
      ...(options.full ? { data: req } : {})
    }));

    if (options.reqId) {
      const target = String(options.reqId).trim().toLowerCase();
      requests = requests.filter((r) => String(r.reqId || '').trim().toLowerCase() === target);
    }
    if (options.index !== undefined && (!options.section || options.section === 'requests')) {
      requests = requests.filter((r) => r.index === options.index);
    }

    return {
      folderIndex,
      name: folder.name || '',
      requestCount: reqs.length,
      requests
    };
  });

  return { metadata, totalFolders: allFolders.length, variables, folders };
}

function inspectPostmanCollection(data, options) {
  const metadata = {
    name: data.info?.name || '',
    schema: data.info?.schema || '',
    variableCount: Array.isArray(data.variable) ? data.variable.length : 0
  };

  const variables = (Array.isArray(data.variable) ? data.variable : [])
    .map((v, index) => ({
      index,
      key: v?.key || '',
      value: v?.value ?? '',
      type: v?.type || 'string',
      ...(options.full ? { data: v } : {})
    }))
    .filter((v) => !options.key || v.key.toLowerCase() === String(options.key).trim().toLowerCase());

  if (options.section === 'variables') {
    return { metadata, variables };
  }
  if (options.section === 'metadata') {
    return { metadata };
  }

  const allItems = Array.isArray(data.item) ? data.item : [];
  const folderEntries = [];
  const rootRequests = [];

  allItems.forEach((entry, topIndex) => {
    if (Array.isArray(entry?.item)) {
      folderEntries.push({ topIndex, folder: entry });
    } else {
      rootRequests.push({ index: topIndex, entry });
    }
  });

  const targetFolders = options.folder !== undefined && options.folder !== ''
    ? [folderEntries[resolveSelectorIndex(folderEntries.map((f) => f.folder), options.folder, 'folder')]]
    : folderEntries;

  const folders = targetFolders.map(({ topIndex, folder }) => {
    let requests = (folder.item || []).map((item, index) => summarizeCollectionItem(item, index, options.full));
    if (options.reqId) {
      const target = String(options.reqId).trim().toLowerCase();
      requests = requests.filter((r) => r.reqId.toLowerCase() === target);
    }
    if (options.index !== undefined && (!options.section || options.section === 'requests')) {
      requests = requests.filter((r) => r.index === options.index);
    }
    return {
      folderIndex: topIndex,
      name: folder.name || '',
      requestCount: Array.isArray(folder.item) ? folder.item.length : 0,
      requests
    };
  });

  return {
    metadata,
    variables,
    folders,
    ...(rootRequests.length > 0 && (options.folder === undefined || options.folder === '')
      ? { rootRequests: rootRequests.map(({ index, entry }) => summarizeCollectionItem(entry, index, options.full)) }
      : {})
  };
}

function summarizeCollectionItem(item, index, full) {
  const reqId = extractCollectionReqId(item?.name);
  const rawUrl = typeof item?.request?.url === 'string'
    ? item.request.url
    : (item?.request?.url?.raw || '');
  return {
    index,
    reqId,
    name: item?.name || '',
    method: item?.request?.method || '',
    url: rawUrl,
    ...(full ? { data: item } : {})
  };
}

function inspectPostmanEnvironment(data, options) {
  const metadata = {
    name: data.name || '',
    scope: data._postman_variable_scope || 'environment',
    totalVariables: Array.isArray(data.values) ? data.values.length : 0
  };

  if (options.section === 'metadata') {
    return { metadata };
  }

  let values = (Array.isArray(data.values) ? data.values : []).map((entry, index) => ({
    index,
    key: entry?.key || '',
    value: entry?.type === 'secret' ? '***' : (entry?.value ?? ''),
    type: entry?.type || 'default',
    enabled: entry?.enabled !== false,
    ...(options.full ? { data: entry } : {})
  }));

  if (options.key) {
    const target = String(options.key).trim().toLowerCase();
    values = values.filter((v) => v.key.toLowerCase() === target);
  }
  if (options.index !== undefined) {
    values = values.filter((v) => v.index === options.index);
  }

  return { metadata, values };
}

function truncateText(text, maxLen) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3)}...`;
}

function parseArgs(argv) {
  const options = {
    inputFilePath: '',
    type: '',
    sheet: undefined,
    folder: undefined,
    section: '',
    reqId: '',
    key: '',
    index: undefined,
    full: false,
    format: 'json',
    showHelp: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
      return options;
    }
    if (arg === '--full') {
      options.full = true;
      continue;
    }
    const next = argv[i + 1];
    if (arg === '--input-file' || arg === '-f') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.inputFilePath = next;
      i += 1;
      continue;
    }
    if (arg === '--type') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.type = next;
      i += 1;
      continue;
    }
    if (arg === '--sheet') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.sheet = next;
      i += 1;
      continue;
    }
    if (arg === '--folder') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.folder = next;
      i += 1;
      continue;
    }
    if (arg === '--section') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.section = next;
      i += 1;
      continue;
    }
    if (arg === '--req-id') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.reqId = next;
      i += 1;
      continue;
    }
    if (arg === '--key') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.key = next;
      i += 1;
      continue;
    }
    if (arg === '--index') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      const parsed = Number(next);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`Invalid --index "${next}". Expected non-negative integer.`);
      }
      options.index = parsed;
      i += 1;
      continue;
    }
    if (arg === '--format') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.format = next.trim().toLowerCase();
      if (!['json', 'text'].includes(options.format)) {
        throw new Error(`Unsupported --format "${next}". Supported: json, text.`);
      }
      i += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!options.inputFilePath) {
    throw new Error('Missing --input-file (-f) path.');
  }
  return options;
}

function formatTextSummary(report) {
  const lines = [
    `File: ${report.file}`,
    `Type: ${report.type}`,
    `Valid: ${report.valid ? 'YES' : `NO (${report.validationError})`}`
  ];
  if (report.warnings?.length) {
    lines.push(`Warnings: ${report.warnings.join('; ')}`);
  }
  if (report.sheets) {
    for (const s of report.sheets) {
      lines.push(`- Sheet [${s.sheetIndex}] ${s.sheetName} (${s.sheetType})`);
      for (const sec of ['guiCases', 'functionCases', 'apiCases']) {
        if (!s[sec]) continue;
        lines.push(`  ${sec} (${s[sec].length}):`);
        for (const item of s[sec]) {
          const label = item.reqId ? `[${item.reqId}] ${item.description}` : `[${item.bigItem}] ${item.testObject}`;
          lines.push(`    [${item.index}] ${label}`);
        }
      }
    }
  }
  if (report.folders) {
    for (const f of report.folders) {
      lines.push(`- Folder [${f.folderIndex}] ${f.name} (${f.requestCount} requests)`);
      for (const r of f.requests || []) {
        lines.push(`    [${r.index}] ${r.reqId ? `[${r.reqId}] ` : ''}${r.method} ${r.path || r.url || r.name}`);
      }
    }
  }
  if (report.values) {
    lines.push(`Environment Variables (${report.values.length}):`);
    for (const v of report.values) {
      lines.push(`  [${v.index}] ${v.key} = ${v.value} (${v.type})`);
    }
  }
  return lines.join('\n');
}

function printUsage() {
  process.stdout.write([
    'Usage: node scripts/inspectJsonSpec.mjs -f <path> [options]',
    '',
    'Reads an existing test case spec, Postman spec, collection, or environment JSON',
    'and outputs a compact, addressable summary for AI agents.',
    '',
    'Options:',
    '  -f, --input-file <path>   Path to JSON file (required)',
    `  --type <type>             Force type: ${SPEC_TYPES.join(', ')}`,
    '  --sheet <name|index>      Filter by sheet name or 0-based index (testcase-spec)',
    '  --folder <name|index>     Filter by folder name or 0-based index (postman-*)',
    '  --section <name>          Filter section (guiCases, functionCases, apiCases, variables, values, metadata, changeHistory)',
    '  --req-id <id>             Filter by ReqID',
    '  --key <key>               Filter variable by key',
    '  --index <n>               Filter item by 0-based index',
    '  --full                    Include full item JSON payloads',
    '  --format <json|text>      Output format (default: json)',
    '  -h, --help                Show help'
  ].join('\n') + '\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.showHelp) {
    printUsage();
    return;
  }

  const { resolvedPath, data } = readJsonFromFile(options.inputFilePath);
  const report = {
    file: path.relative(process.cwd(), resolvedPath) || resolvedPath,
    ...inspectJsonSpec(data, options)
  };

  if (options.format === 'text') {
    process.stdout.write(`${formatTextSummary(report)}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  }
}
