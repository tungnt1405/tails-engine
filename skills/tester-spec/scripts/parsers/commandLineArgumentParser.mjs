import { SUPPORTED_EXPORT_FORMATS } from '../constants/testCaseSheetSpecification.mjs';

export function parseCommandLineArguments(rawArguments) {
  const parsedOptions = {
    inputFilePath: '',
    inputJsonString: '',
    outputFormat: 'csv',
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

    if (currentFlag === '--input-json' || currentFlag === '-j') {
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
    '  -t, --format <ext>        Output format: csv, xlsx, xls (default: csv)',
    '  -o, --output <path>       Output file path (optional)',
    '  -r, --with-report         Include "Record of change" and "Test Report" sheets (default: off)',
    '  -h, --help                Show usage information'
  ].join('\n');
}
