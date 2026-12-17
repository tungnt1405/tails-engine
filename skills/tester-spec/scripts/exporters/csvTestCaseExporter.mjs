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
  const rawRows = [];
  for (let rowIndex = 1; rowIndex <= sheetModel.rowCount; rowIndex += 1) {
    const rowCells = [];
    for (let columnIndex = 1; columnIndex <= sheetModel.columnCount; columnIndex += 1) {
      const cell = sheetModel.cells.get(buildCellKey(rowIndex, columnIndex));
      rowCells.push(resolveCsvCellValue(cell));
    }
    rawRows.push(rowCells);
  }

  const formattedRows = formatCsvRowsForReadability(rawRows, sheetModel.columnCount);
  return formattedRows
    .map((rowCells) => rowCells.map(escapeCsvField).join(','))
    .join('\r\n');
}

function formatCsvRowsForReadability(rawRows, columnCount) {
  const isUiSheet = rawRows[9]?.[0] === 'TC ID';
  const isApiSheet = rawRows[9]?.[0] === '#' && rawRows[9]?.[1] === 'ReqID';

  if (!isUiSheet && !isApiSheet) {
    return rawRows;
  }

  const output = [];
  const blankRow = buildRepeatRow(columnCount, '');
  const heavyDivider = buildRepeatRow(columnCount, '===');
  const lightDivider = buildRepeatRow(columnCount, '---');

  // Metadata (rows 1..4) and Summary (rows 5..8) separated by a blank row
  for (let i = 0; i < 8 && i < rawRows.length; i += 1) {
    if (i === 4) {
      output.push(blankRow);
    }
    output.push(rawRows[i]);
  }

  // Visual separator between Summary and Table Header (replaces raw empty row 9)
  output.push(heavyDivider);
  output.push(blankRow);

  if (isApiSheet) {
    if (rawRows[9]) output.push(rawRows[9]);
    if (rawRows[10]) output.push(rawRows[10]);
    output.push(lightDivider);
    for (let i = 11; i < rawRows.length; i += 1) {
      output.push(rawRows[i]);
    }
    return output;
  }

  // UI sheet: row 10 is single-row header
  if (rawRows[9]) output.push(rawRows[9]);
  output.push(lightDivider);

  let previousBigItem = '';
  let hasEmittedBodyRow = false;

  for (let i = 10; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (isUiSectionDividerRow(row)) {
      if (hasEmittedBodyRow) {
        output.push(blankRow);
      }
      output.push(row);
      output.push(lightDivider);
      previousBigItem = '';
      hasEmittedBodyRow = true;
      continue;
    }

    const currentBigItem = String(row[2] || '').trim();
    if (previousBigItem !== '' && currentBigItem !== '' && currentBigItem !== previousBigItem) {
      output.push(blankRow);
    }
    output.push(row);
    if (currentBigItem !== '') {
      previousBigItem = currentBigItem;
    }
    hasEmittedBodyRow = true;
  }

  return output;
}

function buildRepeatRow(columnCount, token) {
  return Array.from({ length: columnCount }, () => token);
}

function isUiSectionDividerRow(row) {
  const nonEmpty = row.filter((cell) => String(cell).trim() !== '');
  return nonEmpty.length === 1 && (row[1] === 'GUI' || row[1] === 'Function');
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
