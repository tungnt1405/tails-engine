import fs from 'node:fs';
import path from 'node:path';
import {
  buildPostmanCollection,
  buildPostmanEnvironment
} from './builders/postmanCollectionBuilder.mjs';
import { loadAndValidatePostmanInput } from './parsers/postmanInputValidator.mjs';

function parseArgs(argv) {
  const options = {
    inputFilePath: '',
    inputJsonString: '',
    outDir: '.',
    collectionOut: '',
    envOut: '',
    showHelp: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
      return options;
    }
    if (arg === '--input-file' || arg === '-f') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.inputFilePath = argv[++i];
      continue;
    }
    if (arg === '--input-json' || arg === '-j') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.inputJsonString = argv[++i];
      continue;
    }
    if (arg === '--out-dir' || arg === '-d') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.outDir = argv[++i];
      continue;
    }
    if (arg === '--collection-out') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.collectionOut = argv[++i];
      continue;
    }
    if (arg === '--env-out') {
      if (argv[i + 1] === undefined) throw new Error(`Missing value for ${arg}`);
      options.envOut = argv[++i];
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!options.inputFilePath && !options.inputJsonString) {
    throw new Error('Either --input-file (-f) or --input-json (-j) is required.');
  }
  if (options.inputFilePath && options.inputJsonString) {
    throw new Error('Use either --input-file or --input-json, not both.');
  }

  return options;
}

function printUsage() {
  process.stdout.write([
    'Usage: node scripts/generatePostmanFiles.mjs [options]',
    '',
    'Options:',
    '  -f, --input-file <path>      UTF-8 JSON spec file for Postman collection & environment',
    '  -j, --input-json <json>      Inline JSON string',
    '  -d, --out-dir <dir>          Output directory (default: current working directory)',
    '  --collection-out <path>      Explicit output path for .postman_collection.json',
    '  --env-out <path>             Explicit output path for .postman_environment.json',
    '  -h, --help                   Show help'
  ].join('\n') + '\n');
}

function sanitizeSlug(text) {
  return String(text || 'api-test')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'api_test';
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.showHelp) {
    printUsage();
    return;
  }

  const spec = loadAndValidatePostmanInput(options.inputFilePath, options.inputJsonString);

  const collection = buildPostmanCollection(spec);
  const environment = buildPostmanEnvironment(spec);

  const slug = sanitizeSlug(spec.slug || spec.collectionName);
  const outDir = path.resolve(options.outDir);
  const collectionPath = options.collectionOut
    ? path.resolve(options.collectionOut)
    : path.join(outDir, `${slug}.postman_collection.json`);
  const envPath = options.envOut
    ? path.resolve(options.envOut)
    : path.join(outDir, `${slug}.postman_environment.json`);

  fs.mkdirSync(path.dirname(collectionPath), { recursive: true });
  fs.mkdirSync(path.dirname(envPath), { recursive: true });

  fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2), 'utf8');
  fs.writeFileSync(envPath, JSON.stringify(environment, null, 2), 'utf8');

  process.stdout.write(`Generated Postman Collection: ${collectionPath}\n`);
  process.stdout.write(`Generated Postman Environment: ${envPath}\n`);
}

try {
  main();
} catch (err) {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exitCode = 1;
}
