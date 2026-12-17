import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_EXPORT_FORMATS } from '../constants/testCaseSheetSpecification.mjs';

const SKILL_CONFIG_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config.json'
);

function readConfiguredDefaultFormat() {
  const envFormat = String(process.env.TESTER_SPEC_DEFAULT_FORMAT || '').trim().toLowerCase();
  if (envFormat) {
    return envFormat;
  }
  if (fs.existsSync(SKILL_CONFIG_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(SKILL_CONFIG_PATH, 'utf8'));
      const configured = String(parsed?.defaultExportFormat || '').trim().toLowerCase();
      if (configured) return configured;
    } catch (error) {
      throw new Error(`Invalid skill config "${SKILL_CONFIG_PATH}": ${error.message}`);
    }
  }
  return '';
}

export function parseCommandLineArguments(rawArguments) {
  const parsedOptions = {
    inputFilePath: '',
    inputJsonString: '',
    outputFormat: '',
    outputPath: '',
    withReport: false,
    showHelp: false
  };

  for (let index = 0; index < rawArguments.length; index += 1) {
    const currentFlag = rawArguments[index];
    const nextValue = rawArguments[index + 1];

    if (currentFlag === '--help' || currentFlag === '-h') {
      parsedOptions.showHelp = true;
      continue;
    }

    if (currentFlag === '--with-report' || currentFlag === '-r') {
      parsedOptions.withReport = true;
      continue;
    }

    if (currentFlag === '--input-file' || currentFlag === '-f') {
      if (nextValue === undefined) throw new Error(`Missing value for ${currentFlag}.`);
      parsedOptions.inputFilePath = nextValue;
      index += 1;
      continue;
    }

    if (currentFlag === '--input-json' || argIsInputJson(currentFlag)) {
      if (nextValue === undefined) throw new Error(`Missing value for ${currentFlag}.`);
      parsedOptions.inputJsonString = nextValue;
      index += 1;
      continue;
    }

    if (currentFlag === '--format' || currentFlag === '-t') {
      if (nextValue === undefined) throw new Error(`Missing value for ${currentFlag}.`);
      parsedOptions.outputFormat = nextValue.trim().toLowerCase();
      index += 1;
      continue;
    }

    if (currentFlag === '--output' || currentFlag === '-o') {
      if (nextValue === undefined) throw new Error(`Missing value for ${currentFlag}.`);
      parsedOptions.outputPath = nextValue;
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${currentFlag}`);
  }

  validateParsedArguments(parsedOptions);
  return parsedOptions;
}

function argIsInputJson(flag) {
  return flag === '-j';
}

function validateParsedArguments(parsedOptions) {
  if (parsedOptions.showHelp) {
    return;
  }

  if (!parsedOptions.inputFilePath && !parsedOptions.inputJsonString) {
    throw new Error('Missing input source. Provide --input-file (-f) or --input-json (-j).');
  }

  if (parsedOptions.inputFilePath && parsedOptions.inputJsonString) {
    throw new Error('Provide only one input source: either --input-file or --input-json.');
  }

  if (!parsedOptions.outputFormat && parsedOptions.outputPath) {
    const extMatch = parsedOptions.outputPath.trim().toLowerCase().match(/\.(csv|xlsx|xls)$/);
    if (extMatch) {
      parsedOptions.outputFormat = extMatch[1];
    }
  }

  if (!parsedOptions.outputFormat) {
    parsedOptions.outputFormat = readConfiguredDefaultFormat();
  }

  if (!parsedOptions.outputFormat) {
    throw new Error(
      `Missing output format. Pass --format (-t) <${SUPPORTED_EXPORT_FORMATS.join('|')}> or set defaultExportFormat in config.json.`
    );
  }

  if (!SUPPORTED_EXPORT_FORMATS.includes(parsedOptions.outputFormat)) {
    throw new Error(`Unsupported format "${parsedOptions.outputFormat}". Supported: ${SUPPORTED_EXPORT_FORMATS.join(', ')}.`);
  }
}

export function formatCommandLineUsageText() {
  return [
    'Usage: node generateTestCaseFile.mjs [options]',
    '',
    'Options:',
    '  -f, --input-file <path>   Path to JSON file containing test case specification',
    '  -j, --input-json <json>   Raw JSON string containing test case specification',
    '  -t, --format <ext>        Output format: csv, xlsx, xls (or from -o ext / TESTER_SPEC_DEFAULT_FORMAT / config.json)',
    '  -o, --output <path>       Output file path (optional)',
    '  -r, --with-report         Include "Record of change" and "Test Report" sheets (default: off)',
    '  -h, --help                Show usage information'
  ].join('\n');
}
