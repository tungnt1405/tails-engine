import fs from 'node:fs';
import path from 'node:path';
import { buildCellKey } from '../builders/testCaseSheetModelBuilder.mjs';

export function exportWorkbookToCsvFiles(workbookModel, outputFilePath) {
  const writtenFiles = [];
  const parsedPath = path.parse(outputFilePath);
  const hasMultipleSheets = workbookModel.sheets.length > 1;

  workbookModel.sheets.forEach((sheetModel) => {
    const targetFilePath = hasMultipleSheets
      ? path.join(parsedPath.dir, `${parsedPath.name}_${sheetModel.sheetName}.csv`)
      : outputFilePath;

    const csvContent = serializeSheetModelToCsv(sheetModel);
    fs.mkdirSync(path.dirname(targetFilePath), { recursive: true });
    fs.writeFileSync(targetFilePath, '\uFEFF' + csvContent, 'utf8');
    writtenFiles.push(targetFilePath);
  });

  return writtenFiles;
}

function serializeSheetModelToCsv(sheetModel) {
  const csvLines = [];

  for (let rowIndex = 1; rowIndex <= sheetModel.rowCount; rowIndex += 1) {
    const rowCells = [];
    for (let columnIndex = 1; columnIndex <= sheetModel.columnCount; columnIndex += 1) {
      const cell = sheetModel.cells.get(buildCellKey(rowIndex, columnIndex));
      const rawValue = resolveCsvCellValue(cell);
      rowCells.push(escapeCsvField(rawValue));
    }
    csvLines.push(rowCells.join(','));
  }

  return csvLines.join('\r\n');
}

function resolveCsvCellValue(cell) {
  if (!cell) {
    return '';
  }
  if (cell.cachedValue !== undefined) {
    return String(cell.cachedValue);
  }
  return cell.value !== undefined ? String(cell.value) : '';
}

function escapeCsvField(fieldValue) {
  const text = String(fieldValue);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}
