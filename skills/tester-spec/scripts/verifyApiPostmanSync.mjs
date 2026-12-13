import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const options = {
    sheetFile: '',
    postmanFile: '',
    collectionFile: '',
    showHelp: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
      return options;
    }
    if (arg === '--sheet-file' || arg === '-s') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.sheetFile = argv[++i];
      continue;
    }
    if (arg === '--postman-file' || arg === '-p') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.postmanFile = argv[++i];
      continue;
    }
    if (arg === '--collection-file' || arg === '-c') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.collectionFile = argv[++i];
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!options.sheetFile) {
    throw new Error('Missing --sheet-file (-s) path.');
  }
  if (!options.postmanFile && !options.collectionFile) {
    throw new Error('Provide either --postman-file (-p) or --collection-file (-c).');
  }
  if (options.postmanFile && options.collectionFile) {
    throw new Error('Use either --postman-file or --collection-file, not both.');
  }

  return options;
}

function printUsage() {
  process.stdout.write([
    'Usage: node scripts/verifyApiPostmanSync.mjs [options]',
    '',
    'Checks 1-to-1 ReqID mapping between API test case sheet JSON and Postman spec/collection.',
    '',
    'Options:',
    '  -s, --sheet-file <path>       API test case input JSON (with sheetType: "api")',
    '  -p, --postman-file <path>     Postman input spec JSON (mutually exclusive with -c)',
    '  -c, --collection-file <path>  Exported .postman_collection.json (mutually exclusive with -p)',
    '  -h, --help                    Show help'
  ].join('\n') + '\n');
}

function readJsonFile(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function extractSheetReqIds(sheetPayload) {
  const sheets = Array.isArray(sheetPayload?.sheets) ? sheetPayload.sheets : [];
  const apiSheets = sheets.filter((s) => String(s?.sheetType || '').toLowerCase() === 'api');
  if (apiSheets.length === 0) {
    throw new Error('No sheet with sheetType "api" found in sheet JSON.');
  }

  const ids = [];
  const duplicates = [];
  const seen = new Set();

  for (const sheet of apiSheets) {
    for (const tc of sheet.apiCases || []) {
      const reqId = String(tc?.reqId || '').trim();
      if (!reqId) continue;
      if (seen.has(reqId)) {
        duplicates.push(reqId);
      } else {
        seen.add(reqId);
        ids.push(reqId);
      }
    }
  }

  return { ids, duplicates };
}

function extractPostmanSpecReqIds(postmanSpec) {
  const ids = new Set();
  for (const folder of postmanSpec?.folders || []) {
    for (const req of folder?.requests || []) {
      const reqId = String(req?.reqId || '').trim();
      if (reqId) ids.add(reqId);
    }
  }
  return Array.from(ids);
}

function extractCollectionReqIds(collection) {
  const ids = new Set();

  function walkItems(items) {
    for (const item of items || []) {
      if (Array.isArray(item?.item)) {
        walkItems(item.item);
        continue;
      }
      const match = String(item?.name || '').match(/^\[([^\]]+)\]/);
      if (match && match[1]) {
        ids.add(match[1].trim());
      }
    }
  }

  walkItems(collection?.item);
  return Array.from(ids);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.showHelp) {
    printUsage();
    return;
  }

  const sheetPayload = readJsonFile(options.sheetFile);
  const { ids: sheetIds, duplicates } = extractSheetReqIds(sheetPayload);

  const postmanIds = options.postmanFile
    ? extractPostmanSpecReqIds(readJsonFile(options.postmanFile))
    : extractCollectionReqIds(readJsonFile(options.collectionFile));

  const sheetSet = new Set(sheetIds);
  const postmanSet = new Set(postmanIds);

  const missingInPostman = sheetIds.filter((id) => !postmanSet.has(id));
  const extraInPostman = postmanIds.filter((id) => !sheetSet.has(id));

  process.stdout.write(`Sheet API ReqIDs: ${sheetIds.length} | Postman ReqIDs: ${postmanIds.length}\n`);

  if (duplicates.length > 0) {
    process.stderr.write(`Duplicate ReqIDs in sheet: ${duplicates.join(', ')}\n`);
  }
  if (missingInPostman.length > 0) {
    process.stderr.write(`Missing in Postman: ${missingInPostman.join(', ')}\n`);
  }
  if (extraInPostman.length > 0) {
    process.stdout.write(`Extra in Postman (e.g. setup/auth helpers): ${extraInPostman.join(', ')}\n`);
  }

  if (duplicates.length > 0 || missingInPostman.length > 0) {
    process.exitCode = 1;
    return;
  }

  process.stdout.write('OK: Every Sheet API ReqID is mapped in Postman.\n');
}

try {
  main();
} catch (err) {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exitCode = 1;
}
