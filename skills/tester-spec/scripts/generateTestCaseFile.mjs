import path from 'node:path';
import {
  parseCommandLineArguments,
  formatCommandLineUsageText
} from './parsers/commandLineArgumentParser.mjs';
import { loadAndNormalizeTestCaseInput } from './parsers/testCaseInputValidator.mjs';
import { buildWorkbookModel } from './builders/testCaseSheetModelBuilder.mjs';
import { exportWorkbookToCsvFiles } from './exporters/csvTestCaseExporter.mjs';
import { exportWorkbookToXlsxFile } from './exporters/xlsxWorkbookExporter.mjs';
import { exportWorkbookToXlsFile } from './exporters/xlsWorkbookExporter.mjs';

function executeTestCaseGeneration() {
  const options = parseCommandLineArguments(process.argv.slice(2));

  if (options.showHelp) {
    process.stdout.write(`${formatCommandLineUsageText()}\n`);
    return;
  }

  const normalizedInput = loadAndNormalizeTestCaseInput(
    options.inputFilePath,
    options.inputJsonString
  );
  const effectiveWithReport = options.withReport && options.outputFormat !== 'csv';
  if (options.withReport && options.outputFormat === 'csv') {
    process.stderr.write(
      'Warning: --with-report is ignored for CSV output (Record of change / Test Report require xlsx or xls).\n'
    );
  }

  const workbookModel = buildWorkbookModel(normalizedInput, {
    withReport: effectiveWithReport
  });
  const resolvedOutputPath = resolveDefaultOutputPath(options.outputPath, options.outputFormat);

  if (options.outputFormat === 'csv') {
    const createdFiles = exportWorkbookToCsvFiles(workbookModel, resolvedOutputPath);
    process.stdout.write(`Generated CSV: ${createdFiles.join(', ')}\n`);
    return;
  }

  if (options.outputFormat === 'xlsx') {
    const createdFile = exportWorkbookToXlsxFile(workbookModel, resolvedOutputPath);
    process.stdout.write(`Generated XLSX: ${createdFile}\n`);
    return;
  }

  const createdFile = exportWorkbookToXlsFile(workbookModel, resolvedOutputPath);
  process.stdout.write(`Generated XLS: ${createdFile}\n`);
}

function resolveDefaultOutputPath(explicitOutputPath, outputFormat) {
  if (explicitOutputPath) {
    return path.resolve(explicitOutputPath);
  }
  return path.resolve(process.cwd(), `generated-testcases.${outputFormat}`);
}

try {
  executeTestCaseGeneration();
} catch (error) {
  process.stderr.write(`Error: ${error.message}\n`);
  process.exitCode = 1;
}
