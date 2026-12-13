import fs from 'node:fs';
import path from 'node:path';
import { SHEET_COLOR_PALETTE } from '../constants/testCaseSheetSpecification.mjs';
import { buildCellKey } from '../builders/testCaseSheetModelBuilder.mjs';

export function exportWorkbookToXlsFile(workbookModel, outputFilePath) {
  const workbookXml = buildSpreadsheetMlWorkbook(workbookModel);
  fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
  fs.writeFileSync(outputFilePath, workbookXml, 'utf8');
  return outputFilePath;
}

function buildSpreadsheetMlWorkbook(workbookModel) {
  const worksheetsXml = workbookModel.sheets.map(buildSpreadsheetMlWorksheet).join('');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    buildSpreadsheetMlStyles(),
    worksheetsXml,
    '</Workbook>'
  ].join('\n');
}

function buildSpreadsheetMlStyles() {
  return [
    '<Styles>',
    '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Arial" ss:Size="10" ss:Color="#000000"/></Style>',
    buildStyleNode('summaryLabel', toRgbHex(SHEET_COLOR_PALETTE.HEADER_LIGHT_BLUE_FILL), true, 'Left', 'Center', true, true),
    buildStyleNode('summaryValue', '#FFFFFF', false, 'Left', 'Center', true, true),
    buildStyleNode('summaryDate', '#FFFFFF', false, 'Center', 'Center', false, true),
    buildStyleNode('summaryMetricHeader', toRgbHex(SHEET_COLOR_PALETTE.HEADER_LIGHT_BLUE_FILL), true, 'Center', 'Center', false, true),
    buildStyleNode('summaryPassedHeader', toRgbHex(SHEET_COLOR_PALETTE.PASSED_HEADER_FILL), true, 'Center', 'Center', false, true),
    buildStyleNode('summaryFailedHeader', toRgbHex(SHEET_COLOR_PALETTE.FAILED_HEADER_FILL), true, 'Center', 'Center', false, true),
    buildStyleNode('summaryNumber', '#FFFFFF', true, 'Center', 'Center', false, true),
    buildStyleNode('tableHeader', toRgbHex(SHEET_COLOR_PALETTE.TABLE_HEADER_FILL), true, 'Center', 'Center', true, true),
    buildStyleNode('sectionDivider', toRgbHex(SHEET_COLOR_PALETTE.SECTION_DIVIDER_FILL), true, 'Left', 'Center', false, true),
    buildStyleNode('dataLeft', '#FFFFFF', false, 'Left', 'Top', true, true),
    buildStyleNode('dataCenter', '#FFFFFF', false, 'Center', 'Top', true, true),
    buildStyleNode('statusPassed', toRgbHex(SHEET_COLOR_PALETTE.PASSED_CELL_FILL), true, 'Center', 'Top', false, true),
    buildStyleNode('statusPending', toRgbHex(SHEET_COLOR_PALETTE.PENDING_CELL_FILL), true, 'Center', 'Top', false, true),
    buildStyleNode('statusFailed', toRgbHex(SHEET_COLOR_PALETTE.FAILED_CELL_FILL), true, 'Center', 'Top', false, true),
    buildStyleNode('statusRejected', toRgbHex(SHEET_COLOR_PALETTE.REJECTED_CELL_FILL), true, 'Center', 'Top', false, true),
    buildStyleNode('statusNa', toRgbHex(SHEET_COLOR_PALETTE.NA_CELL_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('typeGui', toRgbHex(SHEET_COLOR_PALETTE.TYPE_GUI_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('typeNormal', toRgbHex(SHEET_COLOR_PALETTE.TYPE_NORMAL_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('typeAbnormal', toRgbHex(SHEET_COLOR_PALETTE.TYPE_ABNORMAL_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('typeBoundary', toRgbHex(SHEET_COLOR_PALETTE.TYPE_BOUNDARY_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('priorityHigh', toRgbHex(SHEET_COLOR_PALETTE.PRIORITY_HIGH_FILL), true, 'Center', 'Top', false, true),
    buildStyleNode('priorityMedium', toRgbHex(SHEET_COLOR_PALETTE.PRIORITY_MEDIUM_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('priorityLow', toRgbHex(SHEET_COLOR_PALETTE.PRIORITY_LOW_FILL), false, 'Center', 'Top', false, true),
    buildStyleNode('reportTitle', toRgbHex(SHEET_COLOR_PALETTE.REPORT_TITLE_FILL), true, 'Center', 'Center', false, true),
    buildStyleNode('grayHeader', toRgbHex(SHEET_COLOR_PALETTE.GRAY_HEADER_FILL), true, 'Center', 'Center', false, true),
    buildStyleNode('reportPlainBold', '#FFFFFF', true, 'Left', 'Center', false, false),
    '<Style ss:ID="summaryPercent"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/></Borders><Font ss:FontName="Arial" ss:Size="10" ss:Color="#000000"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/><NumberFormat ss:Format="0%"/></Style>',
    `<Style ss:ID="totalPercent"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/></Borders><Font ss:FontName="Arial" ss:Size="10" ss:Color="#000000" ss:Bold="1"/><Interior ss:Color="${toRgbHex(SHEET_COLOR_PALETTE.TOTAL_PERCENT_FILL)}" ss:Pattern="Solid"/><NumberFormat ss:Format="0%"/></Style>`,
    '</Styles>'
  ].join('\n');
}

function buildStyleNode(styleId, fillHex, isBold, horizontalAlign, verticalAlign, wrapText, hasBorder) {
  const boldAttribute = isBold ? ' ss:Bold="1"' : '';
  const wrapAttribute = wrapText ? ' ss:WrapText="1"' : '';
  const borderXml = hasBorder
    ? '<Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/></Borders>'
    : '';

  return `<Style ss:ID="${styleId}"><Alignment ss:Horizontal="${horizontalAlign}" ss:Vertical="${verticalAlign}"${wrapAttribute}/>${borderXml}<Font ss:FontName="Arial" ss:Size="10" ss:Color="#000000"${boldAttribute}/><Interior ss:Color="${fillHex}" ss:Pattern="Solid"/></Style>`;
}

function buildSpreadsheetMlWorksheet(sheetModel) {
  const mergeMap = buildMergeLookupMap(sheetModel.merges);
  const columnsXml = sheetModel.columnWidths.map((width) =>
    `<Column ss:AutoFitWidth="0" ss:Width="${width * 6}"/>`
  ).join('');

  const rowsXml = [];
  for (let rowIndex = 1; rowIndex <= sheetModel.rowCount; rowIndex += 1) {
    const cellsXml = [];
    for (let columnIndex = 1; columnIndex <= sheetModel.columnCount; columnIndex += 1) {
      const cellKey = buildCellKey(rowIndex, columnIndex);
      const mergeInfo = mergeMap.get(cellKey);
      if (mergeInfo && mergeInfo.skip) {
        continue;
      }

      const cell = sheetModel.cells.get(cellKey);
      if (cell) {
        cellsXml.push(buildSpreadsheetMlCell(columnIndex, cell, mergeInfo));
      }
    }

    if (cellsXml.length > 0) {
      const customHeight = sheetModel.rowHeights.get(rowIndex);
      const heightAttribute = customHeight ? ` ss:Height="${customHeight}"` : '';
      rowsXml.push(`<Row ss:Index="${rowIndex}"${heightAttribute}>${cellsXml.join('')}</Row>`);
    }
  }

  return [
    `<Worksheet ss:Name="${escapeXml(sheetModel.sheetName)}">`,
    `<Table ss:ExpandedColumnCount="${sheetModel.columnCount}" ss:ExpandedRowCount="${sheetModel.rowCount}">`,
    columnsXml,
    rowsXml.join('\n'),
    '</Table>',
    `<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><FrozenNoSplit/><SplitHorizontal>${sheetModel.frozenRows}</SplitHorizontal><TopRowBottomPane>${sheetModel.frozenRows}</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions>`,
    '</Worksheet>'
  ].join('\n');
}

function buildSpreadsheetMlCell(columnIndex, cell, mergeInfo) {
  const styleId = cell.styleKey || 'Default';
  const mergeAcrossAttribute = mergeInfo && mergeInfo.mergeAcross > 0
    ? ` ss:MergeAcross="${mergeInfo.mergeAcross}"`
    : '';
  const mergeDownAttribute = mergeInfo && mergeInfo.mergeDown > 0
    ? ` ss:MergeDown="${mergeInfo.mergeDown}"`
    : '';

  if (cell.formula) {
    const dataType = cell.dataType === 'number' ? 'Number' : 'String';
    const cachedText = cell.cachedValue !== undefined ? escapeXml(String(cell.cachedValue)) : '';
    const r1c1Formula = convertSimpleFormulaToR1C1(cell.formula);
    return `<Cell ss:Index="${columnIndex}" ss:StyleID="${styleId}"${mergeAcrossAttribute}${mergeDownAttribute} ss:Formula="=${escapeXml(r1c1Formula)}"><Data ss:Type="${dataType}">${cachedText}</Data></Cell>`;
  }

  const textValue = cell.value !== undefined ? escapeXml(String(cell.value)) : '';
  return `<Cell ss:Index="${columnIndex}" ss:StyleID="${styleId}"${mergeAcrossAttribute}${mergeDownAttribute}><Data ss:Type="String">${textValue}</Data></Cell>`;
}

function buildMergeLookupMap(merges) {
  const mergeMap = new Map();
  for (const merge of merges) {
    mergeMap.set(buildCellKey(merge.startRow, merge.startCol), {
      skip: false,
      mergeAcross: merge.endCol - merge.startCol,
      mergeDown: merge.endRow - merge.startRow
    });

    for (let rowIndex = merge.startRow; rowIndex <= merge.endRow; rowIndex += 1) {
      for (let columnIndex = merge.startCol; columnIndex <= merge.endCol; columnIndex += 1) {
        if (rowIndex !== merge.startRow || columnIndex !== merge.startCol) {
          mergeMap.set(buildCellKey(rowIndex, columnIndex), { skip: true });
        }
      }
    }
  }
  return mergeMap;
}

function convertSimpleFormulaToR1C1(a1Formula) {
  if (a1Formula.startsWith('"TC-"&ROW()-')) {
    return a1Formula;
  }
  if (a1Formula === 'D3-E3-F3-G3-H3') {
    return 'RC[-5]-RC[-4]-RC[-3]-RC[-2]-RC[-1]';
  }
  return a1Formula.replace(/([A-Z]+)(\d+)/g, (_, columnLetters, rowDigits) => {
    const columnNumber = columnLettersToNumber(columnLetters);
    return `R${rowDigits}C${columnNumber}`;
  });
}

function columnLettersToNumber(letters) {
  let result = 0;
  for (let index = 0; index < letters.length; index += 1) {
    result = result * 26 + (letters.charCodeAt(index) - 64);
  }
  return result;
}

function toRgbHex(argbHex) {
  return `#${argbHex.slice(2)}`;
}

function escapeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, '&#10;');
}
