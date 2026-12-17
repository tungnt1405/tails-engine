import fs from 'node:fs';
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

const VALID_OPS = ['add', 'update', 'delete'];

export function applySpecUpdates(originalData, operations, options = {}) {
  const specType = detectJsonSpecType(originalData, options.type || '');
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new Error('At least one update operation is required.');
  }

  // Validate original structure first when not skipped
  if (!options.skipPreValidate) {
    validateSpecData(originalData, specType);
  }

  const working = structuredClone(originalData);
  const applied = [];

  for (let i = 0; i < operations.length; i += 1) {
    const op = normalizeOperation(operations[i], i);
    const summary = applySingleOperation(working, specType, op);
    applied.push({ step: i, ...summary });
  }

  const postCheck = validateSpecData(working, specType);

  return {
    type: specType,
    valid: postCheck.valid,
    warnings: postCheck.warnings || [],
    applied,
    data: working
  };
}

function normalizeOperation(rawOp, stepIndex) {
  if (!rawOp || typeof rawOp !== 'object' || Array.isArray(rawOp)) {
    throw new Error(`Operation[${stepIndex}] must be an object.`);
  }
  const rawAction = String(rawOp.op || rawOp.action || '').trim().toLowerCase();
  const opAlias = {
    insert: 'add',
    replace: 'update',
    merge: 'update',
    remove: 'delete'
  };
  const op = opAlias[rawAction] || rawAction;
  if (!VALID_OPS.includes(op)) {
    throw new Error(`Operation[${stepIndex}] has invalid op "${rawOp.op || rawOp.action}". Supported: ${VALID_OPS.join(', ')}.`);
  }

  return {
    op,
    replace: rawOp.replace === true || rawAction === 'replace',
    sheet: rawOp.sheet,
    folder: rawOp.folder,
    section: rawOp.section ? String(rawOp.section).trim() : '',
    index: rawOp.index !== undefined && rawOp.index !== null && rawOp.index !== '' ? Number(rawOp.index) : undefined,
    reqId: rawOp.reqId !== undefined ? String(rawOp.reqId).trim() : '',
    key: rawOp.key !== undefined ? String(rawOp.key).trim() : '',
    data: rawOp.data
  };
}

function applySingleOperation(doc, specType, op) {
  if (specType === 'testcase-spec') return applyToTestCaseSpec(doc, op);
  if (specType === 'postman-spec') return applyToPostmanSpec(doc, op);
  if (specType === 'postman-collection') return applyToPostmanCollection(doc, op);
  if (specType === 'postman-environment') return applyToPostmanEnvironment(doc, op);
  throw new Error(`Unsupported spec type: ${specType}`);
}

function applyToTestCaseSpec(doc, op) {
  const section = op.section || (op.sheet === undefined && !op.reqId && op.op === 'update' ? 'root' : '');

  if (section === 'root') {
    if (op.op !== 'update') throw new Error('Only "update" is supported for section "root".');
    assertObjectData(op.data, 'root update');
    Object.assign(doc, op.data);
    return { op: op.op, target: 'root' };
  }

  if (section === 'changeHistory') {
    if (!Array.isArray(doc.changeHistory)) doc.changeHistory = [];
    return mutateArray(doc.changeHistory, op, 'changeHistory');
  }

  if (section === 'sheets' || section === 'sheet') {
    if (op.op === 'add') {
      return mutateArray(doc.sheets, op, 'sheets');
    }
    const sheetIdx = resolveSelectorIndex(doc.sheets, op.sheet ?? op.index, 'sheet');
    if (op.op === 'delete') {
      doc.sheets.splice(sheetIdx, 1);
      return { op: 'delete', target: `sheets[${sheetIdx}]` };
    }
    assertObjectData(op.data, 'sheet update');
    doc.sheets[sheetIdx] = op.replace ? op.data : { ...doc.sheets[sheetIdx], ...op.data };
    return { op: 'update', target: `sheets[${sheetIdx}]` };
  }

  if (['guiCases', 'functionCases', 'apiCases'].includes(section) || op.reqId) {
    const targetSection = section || 'apiCases';
    const { sheetIdx, itemIdx } = resolveTestCaseTarget(doc.sheets, targetSection, op);
    const list = Array.isArray(doc.sheets[sheetIdx][targetSection])
      ? doc.sheets[sheetIdx][targetSection]
      : (doc.sheets[sheetIdx][targetSection] = []);

    const effectiveOp = itemIdx !== undefined ? { ...op, index: itemIdx } : op;
    const result = mutateArray(list, effectiveOp, `sheets[${sheetIdx}].${targetSection}`);
    return result;
  }

  throw new Error(
    `Cannot resolve target in testcase-spec. Specify "section" (root, sheets, changeHistory, guiCases, functionCases, apiCases).`
  );
}

function resolveTestCaseTarget(sheets, section, op) {
  if (op.sheet !== undefined && op.sheet !== '') {
    const sheetIdx = resolveSelectorIndex(sheets, op.sheet, 'sheet');
    const list = Array.isArray(sheets[sheetIdx][section]) ? sheets[sheetIdx][section] : [];
    if (op.op !== 'add' && op.reqId && op.index === undefined) {
      const idx = list.findIndex((c) => String(c?.reqId || '').trim().toLowerCase() === op.reqId.toLowerCase());
      if (idx === -1) throw new Error(`reqId "${op.reqId}" not found in sheet "${sheets[sheetIdx].sheetName}".`);
      return { sheetIdx, itemIdx: idx };
    }
    return { sheetIdx, itemIdx: op.index };
  }

  if (op.op !== 'add' && op.reqId) {
    const matches = [];
    sheets.forEach((s, sIdx) => {
      const list = Array.isArray(s[section]) ? s[section] : [];
      list.forEach((c, cIdx) => {
        if (String(c?.reqId || '').trim().toLowerCase() === op.reqId.toLowerCase()) {
          matches.push({ sheetIdx: sIdx, itemIdx: cIdx });
        }
      });
    });
    if (matches.length === 0) throw new Error(`reqId "${op.reqId}" not found in any sheet.`);
    if (matches.length > 1) throw new Error(`reqId "${op.reqId}" matched multiple sheets; specify "sheet".`);
    return matches[0];
  }

  if (sheets.length === 1) {
    return { sheetIdx: 0, itemIdx: op.index };
  }
  throw new Error('Multiple sheets present; specify "sheet" (name or 0-based index).');
}

function applyToPostmanSpec(doc, op) {
  const section = op.section || (op.key ? 'variables' : (op.folder !== undefined || op.reqId ? 'requests' : 'root'));

  if (section === 'root') {
    if (op.op !== 'update') throw new Error('Only "update" is supported for section "root".');
    assertObjectData(op.data, 'root update');
    Object.assign(doc, op.data);
    return { op: 'update', target: 'root' };
  }

  if (section === 'environment') {
    if (op.op !== 'update') throw new Error('Only "update" is supported for section "environment".');
    assertObjectData(op.data, 'environment update');
    doc.environment = op.replace ? op.data : { ...(doc.environment || {}), ...op.data };
    return { op: 'update', target: 'environment' };
  }

  if (section === 'variables') {
    if (!doc.environment || typeof doc.environment !== 'object') doc.environment = { name: 'Environment', variables: [] };
    if (!Array.isArray(doc.environment.variables)) doc.environment.variables = [];
    const vars = doc.environment.variables;
    const idx = op.op !== 'add' && op.key && op.index === undefined
      ? resolveSelectorIndex(vars, op.key, 'variable key')
      : op.index;
    return mutateArray(vars, { ...op, index: idx }, 'environment.variables');
  }

  if (section === 'folders' || section === 'folder') {
    if (op.op === 'add') return mutateArray(doc.folders, op, 'folders');
    const folderIdx = resolveSelectorIndex(doc.folders, op.folder ?? op.index, 'folder');
    if (op.op === 'delete') {
      doc.folders.splice(folderIdx, 1);
      return { op: 'delete', target: `folders[${folderIdx}]` };
    }
    assertObjectData(op.data, 'folder update');
    doc.folders[folderIdx] = op.replace ? op.data : { ...doc.folders[folderIdx], ...op.data };
    return { op: 'update', target: `folders[${folderIdx}]` };
  }

  if (section === 'requests') {
    const { folderIdx, reqIdx } = resolvePostmanSpecRequestTarget(doc.folders, op);
    const reqs = Array.isArray(doc.folders[folderIdx].requests)
      ? doc.folders[folderIdx].requests
      : (doc.folders[folderIdx].requests = []);
    return mutateArray(reqs, { ...op, index: reqIdx }, `folders[${folderIdx}].requests`);
  }

  throw new Error(`Unsupported section "${section}" for postman-spec.`);
}

function resolvePostmanSpecRequestTarget(folders, op) {
  if (op.folder !== undefined && op.folder !== '') {
    const folderIdx = resolveSelectorIndex(folders, op.folder, 'folder');
    const reqs = folders[folderIdx].requests || [];
    if (op.op !== 'add' && op.reqId && op.index === undefined) {
      const idx = reqs.findIndex((r) => String(r?.reqId || '').trim().toLowerCase() === op.reqId.toLowerCase());
      if (idx === -1) throw new Error(`reqId "${op.reqId}" not found in folder "${folders[folderIdx].name}".`);
      return { folderIdx, reqIdx: idx };
    }
    return { folderIdx, reqIdx: op.index };
  }

  if (op.op !== 'add' && op.reqId) {
    const matches = [];
    folders.forEach((f, fIdx) => {
      (f.requests || []).forEach((r, rIdx) => {
        if (String(r?.reqId || '').trim().toLowerCase() === op.reqId.toLowerCase()) {
          matches.push({ folderIdx: fIdx, reqIdx: rIdx });
        }
      });
    });
    if (matches.length === 0) throw new Error(`reqId "${op.reqId}" not found in any folder.`);
    if (matches.length > 1) throw new Error(`reqId "${op.reqId}" matched multiple folders; specify "folder".`);
    return matches[0];
  }

  if (folders.length === 1) {
    return { folderIdx: 0, reqIdx: op.index };
  }
  throw new Error('Multiple folders present; specify "folder" (name or 0-based index).');
}

function applyToPostmanCollection(doc, op) {
  const section = op.section || (op.key ? 'variables' : (op.folder !== undefined || op.reqId ? 'requests' : 'info'));

  if (section === 'root' || section === 'info') {
    if (op.op !== 'update') throw new Error('Only "update" is supported for section "info".');
    assertObjectData(op.data, 'info update');
    doc.info = op.replace ? op.data : { ...(doc.info || {}), ...op.data };
    return { op: 'update', target: 'info' };
  }

  if (section === 'variables') {
    if (!Array.isArray(doc.variable)) doc.variable = [];
    const idx = op.op !== 'add' && op.key && op.index === undefined
      ? resolveSelectorIndex(doc.variable, op.key, 'variable key')
      : op.index;
    return mutateArray(doc.variable, { ...op, index: idx }, 'variable');
  }

  if (section === 'folders' || section === 'folder') {
    if (op.op === 'add') return mutateArray(doc.item, op, 'item');
    const folderIdx = resolveSelectorIndex(doc.item, op.folder ?? op.index, 'folder');
    if (op.op === 'delete') {
      doc.item.splice(folderIdx, 1);
      return { op: 'delete', target: `item[${folderIdx}]` };
    }
    assertObjectData(op.data, 'folder update');
    doc.item[folderIdx] = op.replace ? op.data : { ...doc.item[folderIdx], ...op.data };
    return { op: 'update', target: `item[${folderIdx}]` };
  }

  if (section === 'requests') {
    const { folderIdx, reqIdx } = resolveCollectionRequestTarget(doc.item, op);
    const folder = doc.item[folderIdx];
    if (!Array.isArray(folder.item)) folder.item = [];
    return mutateArray(folder.item, { ...op, index: reqIdx }, `item[${folderIdx}].item`);
  }

  throw new Error(`Unsupported section "${section}" for postman-collection.`);
}

function resolveCollectionRequestTarget(items, op) {
  if (op.folder !== undefined && op.folder !== '') {
    const folderIdx = resolveSelectorIndex(items, op.folder, 'folder');
    const folder = items[folderIdx];
    if (!Array.isArray(folder?.item)) {
      throw new Error(`item[${folderIdx}] ("${folder?.name}") is not a folder.`);
    }
    if (op.op !== 'add' && op.reqId && op.index === undefined) {
      const idx = folder.item.findIndex((it) => extractCollectionReqId(it?.name).toLowerCase() === op.reqId.toLowerCase());
      if (idx === -1) throw new Error(`reqId "${op.reqId}" not found in folder "${folder.name}".`);
      return { folderIdx, reqIdx: idx };
    }
    return { folderIdx, reqIdx: op.index };
  }

  if (op.op !== 'add' && op.reqId) {
    const matches = [];
    items.forEach((entry, fIdx) => {
      if (!Array.isArray(entry?.item)) return;
      entry.item.forEach((it, rIdx) => {
        if (extractCollectionReqId(it?.name).toLowerCase() === op.reqId.toLowerCase()) {
          matches.push({ folderIdx: fIdx, reqIdx: rIdx });
        }
      });
    });
    if (matches.length === 0) throw new Error(`reqId "${op.reqId}" not found in any collection folder.`);
    if (matches.length > 1) throw new Error(`reqId "${op.reqId}" matched multiple folders; specify "folder".`);
    return matches[0];
  }

  throw new Error('Specify "folder" (name or index) or "reqId" for collection request operation.');
}

function applyToPostmanEnvironment(doc, op) {
  const section = op.section || (op.key || op.index !== undefined || op.op === 'add' ? 'values' : 'root');

  if (section === 'root') {
    if (op.op !== 'update') throw new Error('Only "update" is supported for section "root".');
    assertObjectData(op.data, 'environment root update');
    Object.assign(doc, op.data);
    return { op: 'update', target: 'root' };
  }

  if (section === 'values') {
    if (!Array.isArray(doc.values)) doc.values = [];
    const idx = op.op !== 'add' && op.key && op.index === undefined
      ? resolveSelectorIndex(doc.values, op.key, 'variable key')
      : op.index;
    return mutateArray(doc.values, { ...op, index: idx }, 'values');
  }

  throw new Error(`Unsupported section "${section}" for postman-environment.`);
}

function mutateArray(arr, op, label) {
  if (op.op === 'add') {
    if (op.data === undefined || op.data === null) {
      throw new Error(`"add" operation on ${label} requires "data".`);
    }
    const itemsToInsert = Array.isArray(op.data) ? op.data : [op.data];
    if (op.index !== undefined) {
      if (!Number.isInteger(op.index) || op.index < 0 || op.index > arr.length) {
        throw new Error(`Insert index ${op.index} out of range (0..${arr.length}) for ${label}.`);
      }
      arr.splice(op.index, 0, ...itemsToInsert);
      return { op: 'add', target: `${label}[${op.index}]`, count: itemsToInsert.length };
    }
    const startIdx = arr.length;
    arr.push(...itemsToInsert);
    return { op: 'add', target: `${label}[${startIdx}]`, count: itemsToInsert.length };
  }

  if (op.index === undefined || !Number.isInteger(op.index) || op.index < 0 || op.index >= arr.length) {
    throw new Error(`Target index ${op.index} out of range (0..${Math.max(0, arr.length - 1)}) for ${label}.`);
  }

  if (op.op === 'delete') {
    arr.splice(op.index, 1);
    return { op: 'delete', target: `${label}[${op.index}]` };
  }

  if (op.op === 'update') {
    assertObjectData(op.data, `${label}[${op.index}] update`);
    arr[op.index] = op.replace ? op.data : { ...arr[op.index], ...op.data };
    return { op: 'update', target: `${label}[${op.index}]` };
  }

  throw new Error(`Unsupported op: ${op.op}`);
}

function assertObjectData(data, context) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${context} requires "data" to be a JSON object.`);
  }
}

function parseArgs(argv) {
  const options = {
    inputFilePath: '',
    outPath: '',
    type: '',
    patchFilePath: '',
    patchJsonString: '',
    op: '',
    sheet: undefined,
    folder: undefined,
    section: '',
    index: undefined,
    reqId: '',
    key: '',
    dataFilePath: '',
    dataJsonString: '',
    replace: false,
    dryRun: false,
    skipPreValidate: false,
    showHelp: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
      return options;
    }
    if (arg === '--replace') {
      options.replace = true;
      continue;
    }
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    if (arg === '--skip-pre-validate') {
      options.skipPreValidate = true;
      continue;
    }
    const next = argv[i + 1];
    if (arg === '--input-file' || arg === '-f') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.inputFilePath = next;
      i += 1;
      continue;
    }
    if (arg === '--out' || arg === '-o') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.outPath = next;
      i += 1;
      continue;
    }
    if (arg === '--type') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.type = next;
      i += 1;
      continue;
    }
    if (arg === '--patch-file' || arg === '-p') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.patchFilePath = next;
      i += 1;
      continue;
    }
    if (arg === '--patch-json') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.patchJsonString = next;
      i += 1;
      continue;
    }
    if (arg === '--op') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.op = next;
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
    if (arg === '--data-file') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.dataFilePath = next;
      i += 1;
      continue;
    }
    if (arg === '--data') {
      if (next === undefined) throw new Error(`Missing value for ${arg}`);
      options.dataJsonString = next;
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

function buildOperationsFromCli(options) {
  if (options.patchFilePath && options.patchJsonString) {
    throw new Error('Use either --patch-file or --patch-json, not both.');
  }
  if (options.patchFilePath || options.patchJsonString) {
    const rawPatch = options.patchFilePath
      ? readJsonFromFile(options.patchFilePath).data
      : JSON.parse(options.patchJsonString);
    if (Array.isArray(rawPatch)) return rawPatch;
    if (Array.isArray(rawPatch?.operations)) return rawPatch.operations;
    if (rawPatch && typeof rawPatch === 'object' && (rawPatch.op || rawPatch.action)) return [rawPatch];
    throw new Error('Patch JSON must be an operation object, an array of operations, or { "operations": [...] }.');
  }

  if (!options.op) {
    throw new Error('Provide --patch-file (-p), --patch-json, or --op <add|update|delete>.');
  }
  if (options.dataFilePath && options.dataJsonString) {
    throw new Error('Use either --data-file or --data, not both.');
  }
  let dataPayload;
  if (options.dataFilePath) {
    dataPayload = readJsonFromFile(options.dataFilePath).data;
  } else if (options.dataJsonString) {
    dataPayload = JSON.parse(options.dataJsonString);
  }

  return [{
    op: options.op,
    replace: options.replace,
    sheet: options.sheet,
    folder: options.folder,
    section: options.section,
    index: options.index,
    reqId: options.reqId,
    key: options.key,
    data: dataPayload
  }];
}

function printUsage() {
  process.stdout.write([
    'Usage: node scripts/updateJsonSpec.mjs -f <target.json> [options]',
    '',
    'Validates and applies targeted add/update/delete operations to an existing',
    'test case spec, Postman spec, collection, or environment JSON.',
    '',
    'Options:',
    '  -f, --input-file <path>   Target JSON file to inspect & update (required)',
    '  -o, --out <path>          Output file path (default: overwrite --input-file)',
    `  --type <type>             Force type: ${SPEC_TYPES.join(', ')}`,
    '  -p, --patch-file <path>   JSON file with { "operations": [...] } or operation[]',
    '  --patch-json <json>       Inline JSON patch',
    '  --op <add|update|delete>  Single operation mode',
    '  --sheet <name|index>      Target sheet (testcase-spec)',
    '  --folder <name|index>     Target folder (postman-spec / postman-collection)',
    '  --section <name>          Target section (guiCases, functionCases, apiCases, requests, variables, values, root, ...)',
    '  --index <n>               0-based item index',
    '  --req-id <id>             Target ReqID',
    '  --key <key>               Target variable key',
    '  --data-file <path>        JSON file containing new/updated item payload',
    '  --data <json>             Inline JSON payload',
    '  --replace                 Replace target object instead of merging fields',
    '  --dry-run                 Validate and preview without writing file',
    '  --skip-pre-validate       Skip validation before applying operations',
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
  const operations = buildOperationsFromCli(options);
  const result = applySpecUpdates(data, operations, {
    type: options.type,
    skipPreValidate: options.skipPreValidate
  });

  const targetOut = options.outPath ? path.resolve(options.outPath) : resolvedPath;
  if (!options.dryRun) {
    fs.mkdirSync(path.dirname(targetOut), { recursive: true });
    fs.writeFileSync(targetOut, `${JSON.stringify(result.data, null, 2)}\n`, 'utf8');
  }

  process.stdout.write(`${JSON.stringify({
    file: path.relative(process.cwd(), targetOut) || targetOut,
    type: result.type,
    valid: result.valid,
    dryRun: options.dryRun,
    warnings: result.warnings,
    applied: result.applied
  }, null, 2)}\n`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  }
}
