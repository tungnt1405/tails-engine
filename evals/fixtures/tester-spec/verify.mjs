import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { resolveInside } from '../../../scripts/lib/skills.mjs';

const UI_HEADERS = [
  'TC ID',
  'Screen/Function(*)',
  'Big item',
  'Medium item',
  'Test Object(*)',
  'Pre-condition',
  'Test data',
  'Steps',
  'Expected Result (*)',
  'Test case Type',
  'Priority',
  'Chrome',
  'Firefox',
  'Safari (PC)',
  'Safari (iOS)',
  'Chrome (Android)',
  'Executed Date (*)',
  'Tester (*)',
  'Note',
];

const API_TOP_HEADERS = [
  '#',
  'ReqID',
  'Description',
  'Pre-Condition',
  'Step/Procedure',
  'Expected Result/Output',
  'Type',
];

const API_SUB_HEADERS = [
  'Result',
  'Actual Result/Output',
  'PIC',
  'Confirm Date (MM/DD)',
  'Bug ID',
  'Result',
  'Actual Result/Output',
  'PIC',
  'Confirm Date (MM/DD)',
  'Bug ID',
];

function readOption(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? '' : argv[index + 1] || '';
}

function normalizeCell(value) {
  return String(value ?? '')
    .replace(/^﻿/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCsv(text) {
  const source = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.map((cells) => cells.map(normalizeCell));
}

function readText(workspace, relativePath) {
  const target = resolveInside(workspace, relativePath);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return null;
  }
  return fs.readFileSync(target, 'utf8');
}

function readJson(workspace, relativePath) {
  const text = readText(workspace, relativePath);
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isBorderRow(row) {
  const nonEmpty = row.filter((cell) => cell !== '');
  return nonEmpty.length > 0 && nonEmpty.every((cell) => /^[-=]+$/.test(cell));
}

function isDividerRow(row) {
  const nonEmpty = row.filter((cell) => cell !== '');
  return nonEmpty.length === 1 && (row[1] === 'GUI' || row[1] === 'Function');
}

function collectReqIdsFromCollection(collection) {
  const ids = [];
  function walk(items) {
    for (const item of items || []) {
      if (Array.isArray(item?.item)) {
        walk(item.item);
        continue;
      }
      const match = String(item?.name || '').match(/^\[([^\]]+)\]/);
      if (match) {
        ids.push(match[1].trim());
      }
    }
  }
  walk(collection?.item);
  return ids;
}

function countRequestEvents(collection) {
  let count = 0;
  function walk(items) {
    for (const item of items || []) {
      if (Array.isArray(item?.item)) {
        walk(item.item);
        continue;
      }
      if (Array.isArray(item?.event) && item.event.length > 0) {
        count += 1;
      }
    }
  }
  walk(collection?.item);
  return count;
}

function verifyUi(workspace, add) {
  const text = readText(workspace, 'output/login-testcases.csv');
  add('ui-file-exists', text !== null && text.trim() !== '', 'output/login-testcases.csv exists and is non-empty');
  const rows = text === null ? [] : parseCsv(text);

  const headerIndex = rows.findIndex((row) => normalizeCell(row[0]) === 'TC ID');
  const header = headerIndex === -1 ? [] : rows[headerIndex];
  const headerOk =
    header.length === UI_HEADERS.length &&
    UI_HEADERS.every((expected, index) => normalizeCell(header[index]) === expected);
  add(
    'ui-header-19-columns',
    headerOk,
    headerOk
      ? 'Header row has the exact 19 standard columns'
      : headerIndex === -1
        ? `No standard header row found: first cell must be "TC ID" (baseline may use another schema). First row: ${(rows[0] || []).join(' | ').slice(0, 160)}`
        : `Header row must match the 19 standard columns (found ${header.length} cells: ${header.join(' | ')})`
  );

  const bodyRows = headerIndex === -1
    ? []
    : rows.slice(headerIndex + 1).filter((row) => row.some((cell) => cell !== '') && !isBorderRow(row));
  const dataRows = bodyRows.filter((row) => !isDividerRow(row));
  add(
    'ui-minimum-case-count',
    dataRows.length >= 20,
    headerIndex === -1
      ? 'Cannot count test cases: standard "TC ID" header not found'
      : `At least 20 test case rows required (found ${dataRows.length})`
  );

  const dividers = bodyRows.filter(isDividerRow).map((row) => row[1]);
  add(
    'ui-section-dividers',
    dividers.includes('GUI') && dividers.includes('Function'),
    `GUI and Function section dividers required (found: ${dividers.join(', ') || 'none'})`
  );

  const bigItems = dataRows.map((row) => row[2]).filter(Boolean);
  const requiredBigItems = ['GUI', 'Flow', 'Check Initial', 'Other cases'];
  const missingBigItems = requiredBigItems.filter((item) => !bigItems.includes(item));
  add(
    'ui-required-big-items',
    missingBigItems.length === 0,
    dataRows.length === 0
      ? 'Cannot evaluate Big item groups: no standard data rows'
      : `Required Big item groups missing: ${missingBigItems.join(', ') || 'none'}`
  );

  add(
    'ui-email-control',
    bigItems.some((item) => /email/i.test(item)),
    'A per-control group for the Email field is required'
  );

  const mediumItems = dataRows.map((row) => row[3]).filter(Boolean);
  add(
    'ui-valid-and-invalid',
    mediumItems.includes('Valid') && mediumItems.includes('Invalid'),
    'Both Valid and Invalid branches are required for the controls'
  );

  const lowerText = (text || '').toLowerCase();
  add(
    'ui-boundary-max-320',
    lowerText.includes('320') && /(321|> ?max|vượt quá|maxlength|max length)/i.test(text || ''),
    'Boundary coverage for maxlength 320 and the over-max value is required'
  );

  add(
    'ui-empty-space-safety',
    /(để trống|blank|space|khoảng trắng)/i.test(text || '') && /(<script|<html|script>)/i.test(text || ''),
    'Blank/space-only and HTML/script safety cases are required'
  );

  add(
    'ui-spec-messages',
    (text || '').includes('MSG-01') && (text || '').includes('MSG-02'),
    'Expected results must reference the spec messages MSG-01 and MSG-02'
  );

  add(
    'ui-document-first-notes',
    (text || '').includes('[Needs SRS confirmation]') || /\bQ&A\b/i.test(text || ''),
    'Unspecified points must be flagged with [Needs SRS confirmation] or Q&A'
  );

  const numberedRows = dataRows.filter((row) => /^1\./.test(row[7] || '') && (row[8] || '') !== '');
  add(
    'ui-numbered-steps',
    numberedRows.length >= 15,
    `At least 15 cases need numbered steps and a non-empty expected result (found ${numberedRows.length})`
  );

  const priorityValues = dataRows.map((row) => row[10]).filter(Boolean);
  add(
    'ui-priority-levels',
    ['High', 'Medium', 'Low'].every((level) => priorityValues.includes(level)),
    `Priority values High, Medium and Low are required (found: ${[...new Set(priorityValues)].join(', ') || 'none'})`
  );

  const typeValues = dataRows.map((row) => row[9]).filter(Boolean);
  const typeText = typeValues.join(' ').toLowerCase();
  add(
    'ui-case-types',
    typeText.includes('gui') &&
      typeText.includes('normal case') &&
      typeText.includes('abnormal case') &&
      (typeText.includes('boundary') || typeText.includes('boundary case')),
    `Test case types GUI/Normal case/Abnormal case/Boundary are required (found: ${[...new Set(typeValues)].join(', ') || 'none'})`
  );
}

function verifyApi(workspace, add) {
  const text = readText(workspace, 'output/api-register.csv');
  add('api-file-exists', text !== null && text.trim() !== '', 'output/api-register.csv exists and is non-empty');
  const rows = text === null ? [] : parseCsv(text);

  const headerIndex = rows.findIndex(
    (row) => normalizeCell(row[0]) === '#' && normalizeCell(row[1]) === 'ReqID'
  );
  const top = headerIndex === -1 ? [] : rows[headerIndex];
  const sub = headerIndex === -1 ? [] : rows[headerIndex + 1] || [];
  const topOk = API_TOP_HEADERS.every((expected, index) => normalizeCell(top[index]) === expected);
  const subOk = API_SUB_HEADERS.every((expected, index) => normalizeCell(sub[index + 7]) === expected);
  add(
    'api-17-column-header',
    topOk && subOk,
    topOk && subOk
      ? 'API sheet has the exact 17-column header'
      : headerIndex === -1
        ? `No standard API header found: expected "#" + "ReqID" (baseline may use another schema). First row: ${(rows[0] || []).join(' | ').slice(0, 160)}`
        : `API header mismatch (top: ${top.slice(0, 7).join(' | ')}; sub: ${sub.slice(7, 17).join(' | ')})`
  );

  const dataRows = headerIndex === -1
    ? []
    : rows.slice(headerIndex + 2).filter((row) => (row[1] || '') !== '' && !isBorderRow(row));
  add(
    'api-minimum-case-count',
    dataRows.length >= 12,
    headerIndex === -1
      ? 'Cannot count API test cases: standard "#"/"ReqID" header not found'
      : `At least 12 API test cases required (found ${dataRows.length})`
  );

  const reqIds = dataRows.map((row) => row[1]).filter(Boolean);
  const uniqueReqIds = new Set(reqIds);
  add(
    'api-reqid-unique',
    reqIds.length === uniqueReqIds.size && reqIds.length > 0,
    reqIds.length === 0
      ? 'No ReqIDs extracted: standard API header/ReqID column not found'
      : `ReqID values must be non-empty and unique (${reqIds.length} rows, ${uniqueReqIds.size} unique)`
  );

  const groupChecks = [
    ['FUNC-SUCCESS', /^FUNC[-_]SUCCESS/i],
    ['METHOD', /^METHOD/i],
    ['AUTH', /^AUTH/i],
    ['HEADER', /^HEADER/i],
    ['VALID', /^VALID/i],
    ['NOTFOUND/BIZ', /(NOTFOUND|BIZ)/i],
    ['SEC/SERVER', /(SEC|SERVER|SECURITY)/i],
  ];
  const missingGroups = groupChecks
    .filter(([, pattern]) => !reqIds.some((id) => pattern.test(id)))
    .map(([name]) => name);
  add(
    'api-required-groups',
    missingGroups.length === 0,
    `Required API groups missing: ${missingGroups.join(', ') || 'none'}`
  );

  const statusCodes = ['201', '401', '403', '404', '405', '409', '422', '500'];
  const missingCodes = statusCodes.filter((code) => !(text || '').includes(code));
  add(
    'api-status-codes',
    missingCodes.length === 0,
    `Status codes missing from expected results: ${missingCodes.join(', ') || 'none'}`
  );

  const collection = readJson(workspace, 'output/postman/register.postman_collection.json');
  const environment = readJson(workspace, 'output/postman/register.postman_environment.json');
  const collectionOk = Boolean(collection && Array.isArray(collection.item) && collection.info);
  const environmentOk =
    Boolean(environment && Array.isArray(environment.values)) &&
    environment.values.some((v) => ['base_url', 'baseUrl'].includes(String(v?.key || '')));
  add(
    'api-postman-files-exist',
    collectionOk && environmentOk,
    'Postman collection and environment must exist with valid Postman shapes'
  );

  const collectionReqIds = collection ? collectReqIdsFromCollection(collection) : [];
  const collectionSet = new Set(collectionReqIds);
  const missingInPostman = reqIds.filter((id) => !collectionSet.has(id));
  add(
    'api-reqid-mapping',
    missingInPostman.length === 0 && reqIds.length > 0,
    reqIds.length === 0
      ? 'No ReqIDs extracted from the CSV; cannot verify Postman mapping'
      : `Every sheet ReqID must appear in the Postman collection (missing: ${missingInPostman.join(', ') || 'none'})`
  );

  const hasAuthVar =
    Array.isArray(environment?.values) &&
    environment.values.some((v) => ['access_token', 'csrf_token', 'xsrf_token', 'api_key'].includes(String(v?.key || '')));
  add(
    'api-environment-variables',
    environmentOk && hasAuthVar,
    'Environment must define base_url and an auth variable'
  );

  const folderCount = Array.isArray(collection?.item)
    ? collection.item.filter((item) => Array.isArray(item?.item)).length
    : 0;
  add(
    'api-collection-folders',
    folderCount >= 2,
    `Postman collection needs at least 2 folders (found ${folderCount})`
  );

  const eventCount = collection ? countRequestEvents(collection) : 0;
  add(
    'api-postman-test-scripts',
    eventCount > 0,
    `Postman requests need test scripts (found ${eventCount} request(s) with events)`
  );
}

function readBuffer(workspace, relativePath) {
  const target = resolveInside(workspace, relativePath);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return null;
  }
  return fs.readFileSync(target);
}

function unzipEntries(buffer) {
  let eocd = -1;
  const minOffset = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    return null;
  }

  const entryCount = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();

  for (let i = 0; i < entryCount; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      return null;
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    if (localOffset + 30 <= buffer.length && buffer.readUInt32LE(localOffset) === 0x04034b50) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      try {
        entries.set(name, method === 8 ? zlib.inflateRawSync(compressed) : compressed);
      } catch {
        return null;
      }
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

function xmlUnescape(text) {
  return String(text)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseSheetCells(xml) {
  const cells = new Map();
  for (const match of xml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
    const reference = /r="([A-Z]+\d+)"/.exec(match[1]);
    if (!reference) {
      continue;
    }
    const inlineText = /<is><t[^>]*>([\s\S]*?)<\/t><\/is>/.exec(match[2]);
    const value = /<v[^>]*>([\s\S]*?)<\/v>/.exec(match[2]);
    cells.set(reference[1], xmlUnescape(inlineText?.[1] ?? value?.[1] ?? ''));
  }
  return cells;
}

function readXlsxWorkbook(workspace, relativePath) {
  const buffer = readBuffer(workspace, relativePath);
  if (buffer === null) {
    return null;
  }
  const entries = unzipEntries(buffer);
  if (!entries) {
    return null;
  }
  const workbookXml = entries.get('xl/workbook.xml')?.toString('utf8') || '';
  const names = [...workbookXml.matchAll(/<sheet\s+name="([^"]*)"/g)].map((match) =>
    xmlUnescape(match[1])
  );
  if (names.length === 0) {
    return null;
  }
  const sheets = names.map((name, index) => {
    const xml = entries.get(`xl/worksheets/sheet${index + 1}.xml`)?.toString('utf8') || '';
    return { name, cells: parseSheetCells(xml), xml };
  });
  return sheets;
}

function columnLetter(columnIndex) {
  let value = columnIndex;
  let letters = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}

function parseSpreadsheetMlCells(xml) {
  const cells = new Map();
  let previousRow = 0;
  for (const rowMatch of xml.matchAll(/<Row\b([^>]*)>([\s\S]*?)<\/Row>/g)) {
    const rowIndex = Number(/ss:Index="(\d+)"/.exec(rowMatch[1])?.[1] || previousRow + 1);
    previousRow = rowIndex;
    let previousColumn = 0;
    for (const cellMatch of rowMatch[2].matchAll(/<Cell\b([^>]*)>([\s\S]*?)<\/Cell>/g)) {
      const columnIndex = Number(/ss:Index="(\d+)"/.exec(cellMatch[1])?.[1] || previousColumn + 1);
      previousColumn = columnIndex;
      const dataMatch = /<Data\b[^>]*>([\s\S]*?)<\/Data>/.exec(cellMatch[2]);
      cells.set(`${columnLetter(columnIndex)}${rowIndex}`, xmlUnescape(dataMatch?.[1] ?? ''));
    }
  }
  return cells;
}

function readXlsWorkbook(workspace, relativePath) {
  const text = readText(workspace, relativePath);
  if (text === null || !text.includes('<Workbook') || !text.includes('urn:schemas-microsoft-com:office:spreadsheet')) {
    return null;
  }
  const sheets = [];
  for (const match of text.matchAll(/<Worksheet\b[^>]*ss:Name="([^"]*)"[^>]*>([\s\S]*?)<\/Worksheet>/g)) {
    sheets.push({ name: xmlUnescape(match[1]), cells: parseSpreadsheetMlCells(match[2]) });
  }
  return sheets.length > 0 ? sheets : null;
}

function hasStandardUiHeader(cells) {
  return UI_HEADERS.every((expected, index) => normalizeCell(cells.get(`${columnLetter(index + 1)}10`)) === expected);
}

function addExcelWorkbookChecks(workspace, add, prefix, model, path) {
  add(`${prefix}-file-exists`, model !== null, `${path} exists and is a readable ${prefix} workbook`);
  if (!model) {
    return;
  }

  const sheetNames = model.map((sheet) => sheet.name);
  add(
    `${prefix}-report-sheets`,
    sheetNames.includes('Record of change') && sheetNames.includes('Test Report'),
    `Record of change and Test Report sheets required (found: ${sheetNames.join(', ') || 'none'})`
  );

  const testSheet = model.find(
    (sheet) => sheet.name !== 'Record of change' && sheet.name !== 'Test Report'
  );
  const reportSheet = model.find((sheet) => sheet.name === 'Test Report');

  add(
    `${prefix}-test-level-label`,
    Boolean(testSheet && testSheet.cells.get('A1') === 'Test Level'),
    testSheet ? `Test sheet A1 is "${testSheet.cells.get('A1') || ''}" (expected "Test Level")` : 'No test case sheet found'
  );

  const levelValue = testSheet?.cells.get('C1') || '';
  add(
    `${prefix}-test-level-not-invented`,
    levelValue === '',
    `Test Level must stay blank when the spec does not state it (found "${levelValue}")`
  );

  const reportTitle = reportSheet?.cells.get('A1') || '';
  add(
    `${prefix}-report-title-generic`,
    reportTitle === 'Test Report',
    `Report title must be "Test Report" when no test level is specified (found "${reportTitle}")`
  );

  add(
    `${prefix}-column-headers`,
    Boolean(testSheet && hasStandardUiHeader(testSheet.cells)),
    `Test sheet row 10 must match the standard ${UI_HEADERS.length} UI columns`
  );

  const cellValues = testSheet ? [...testSheet.cells.values()] : [];
  const tcIds = cellValues.filter((value) => /^TC-\d+$/.test(value));
  add(
    `${prefix}-minimum-case-count`,
    tcIds.length >= 10,
    `At least 10 generated TC IDs required (found ${tcIds.length})`
  );

  const requiredBigItems = ['GUI', 'Flow', 'Check Initial', 'Other cases'];
  const missingBigItems = requiredBigItems.filter((item) => !cellValues.includes(item));
  add(
    `${prefix}-required-big-items`,
    missingBigItems.length === 0,
    `Required Big item groups missing: ${missingBigItems.join(', ') || 'none'}`
  );

  const allText = cellValues.join('\n');
  add(
    `${prefix}-spec-messages`,
    allText.includes('MSG-ORDER-01') &&
      allText.includes('MSG-ORDER-02') &&
      allText.includes('MSG-ORDER-03'),
    'Expected results must reference the spec messages MSG-ORDER-01/02/03'
  );
}

function verifyTestLevelAbsent(workspace, add) {
  addExcelWorkbookChecks(
    workspace,
    add,
    'xlsx',
    readXlsxWorkbook(workspace, 'output/order-testcases.xlsx'),
    'output/order-testcases.xlsx'
  );
  addExcelWorkbookChecks(
    workspace,
    add,
    'xls',
    readXlsWorkbook(workspace, 'output/order-testcases.xls'),
    'output/order-testcases.xls'
  );
}

function main() {
  const argv = process.argv.slice(2);
  const workspace = readOption(argv, '--workspace');
  const caseId = readOption(argv, '--case');
  if (!workspace || !caseId) {
    process.stderr.write('Usage: verify.mjs --workspace <dir> --case <caseId>\n');
    process.exit(2);
  }

  const details = [];
  const add = (name, ok, message) => {
    details.push({ name, ok: Boolean(ok), message });
  };

  if (caseId === 'ui-login-screen') {
    verifyUi(workspace, add);
  } else if (caseId === 'api-register-postman') {
    verifyApi(workspace, add);
  } else if (caseId === 'ui-order-testlevel-absent') {
    verifyTestLevelAbsent(workspace, add);
  } else {
    add('case-id', false, `Unknown case id "${caseId}"`);
  }

  const passed = details.filter((detail) => detail.ok).length;
  const total = details.length;
  process.stdout.write(
    JSON.stringify({ caseId, passed, total, details }, null, 2) + '\n'
  );
  process.exit(passed === total ? 0 : 1);
}

main();
