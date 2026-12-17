import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_EXPORT_FORMATS } from '../constants/testCaseSheetSpecification.mjs';

const SKILL_CONFIG_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config.json'
);

function readSkillConfig() {
  if (!fs.existsSync(SKILL_CONFIG_PATH)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(SKILL_CONFIG_PATH, 'utf8')) || {};
  } catch (error) {
    throw new Error(`Invalid skill config "${SKILL_CONFIG_PATH}": ${error.message}`);
  }
}

function readConfiguredDefaultFormat() {
  const envFormat = String(process.env.TESTER_SPEC_DEFAULT_FORMAT || '').trim().toLowerCase();
  if (envFormat) {
    return envFormat;
  }
  const config = readSkillConfig();
  return String(config?.defaultExportFormat || '').trim().toLowerCase();
}

function parseBooleanFlag(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return null;
}

function readConfiguredWithReport() {
  const envRaw = process.env.TESTER_SPEC_WITH_REPORT;
  if (envRaw !== undefined && String(envRaw).trim() !== '') {
    const parsedEnv = parseBooleanFlag(envRaw);
    if (parsedEnv !== null) return parsedEnv;
  }
  const config = readSkillConfig();
  return Boolean(config?.defaultWithReport);
}

export function parseCommandLineArguments(rawArguments) {
  const parsedOptions = {
    inputFilePath: '',
    inputJsonString: '',
    outputFormat: '',
    outputPath: '',
    withReport: null,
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

    if (currentFlag === '--no-report') {
      parsedOptions.withReport = false;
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

  if (parsedOptions.withReport === null) {
    parsedOptions.withReport = readConfiguredWithReport();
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
    '  -r, --with-report         Include "Record of change" and "Test Report" sheets (csv, xlsx, xls)',
    '  --no-report               Disable report sheets even if defaultWithReport is true in config.json',
    '  -h, --help                Show usage information'
  ].join('\n');
}
