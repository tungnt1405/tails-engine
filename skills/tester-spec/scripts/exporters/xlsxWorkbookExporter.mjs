import fs from 'node:fs';
import path from 'node:path';
import { SHEET_COLOR_PALETTE } from '../constants/testCaseSheetSpecification.mjs';
import { buildCellKey } from '../builders/testCaseSheetModelBuilder.mjs';
import { createZipArchiveBuffer } from './zipArchiveBuilder.mjs';

const STYLE_INDEX_BY_KEY = {
  default: 0,
  summaryLabel: 1,
  summaryValue: 2,
  summaryDate: 3,
  summaryMetricHeader: 4,
  summaryPassedHeader: 5,
  summaryFailedHeader: 6,
  summaryNumber: 7,
  tableHeader: 8,
  sectionDivider: 9,
  dataLeft: 10,
  dataCenter: 11,
  statusPassed: 12,
  statusPending: 13,
  statusFailed: 14,
  reportTitle: 15,
  grayHeader: 16,
  reportPlainBold: 17,
  summaryPercent: 18,
  totalPercent: 19,
  statusRejected: 20,
  statusNa: 21,
  typeGui: 22,
  typeNormal: 23,
  typeAbnormal: 24,
  typeBoundary: 25,
  priorityHigh: 26,
  priorityMedium: 27,
  priorityLow: 28
};

export function exportWorkbookToXlsxFile(workbookModel, outputFilePath) {
  const archiveEntries = [
    { path: '[Content_Types].xml', content: buildContentTypesXml(workbookModel.sheets.length) },
    { path: '_rels/.rels', content: buildRootRelationshipsXml() },
    { path: 'xl/workbook.xml', content: buildWorkbookXml(workbookModel.sheets) },
    { path: 'xl/_rels/workbook.xml.rels', content: buildWorkbookRelationshipsXml(workbookModel.sheets.length) },
    { path: 'xl/styles.xml', content: buildStylesXml() }
  ];

  workbookModel.sheets.forEach((sheetModel, index) => {
    archiveEntries.push({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      content: buildWorksheetXml(sheetModel)
    });
  });

  const zipBuffer = createZipArchiveBuffer(archiveEntries);
  fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
  fs.writeFileSync(outputFilePath, zipBuffer);
  return outputFilePath;
}

function buildContentTypesXml(sheetCount) {
  const sheetOverrides = Array.from({ length: sheetCount }, (_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    sheetOverrides,
    '</Types>'
  ].join('');
}

function buildRootRelationshipsXml() {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>'
  ].join('');
}

function buildWorkbookXml(sheets) {
  const sheetElements = sheets.map((sheetModel, index) =>
    `<sheet name="${escapeXmlAttribute(sheetModel.sheetName)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
  ).join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets>${sheetElements}</sheets>`,
    '</workbook>'
  ].join('');
}

function buildWorkbookRelationshipsXml(sheetCount) {
  const sheetRelationships = Array.from({ length: sheetCount }, (_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  ).join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    sheetRelationships,
    `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    '</Relationships>'
  ].join('');
}

function buildStylesXml() {
  const fillColors = [
    null,
    null,
    SHEET_COLOR_PALETTE.WHITE_FILL,
    SHEET_COLOR_PALETTE.TABLE_HEADER_FILL,
    SHEET_COLOR_PALETTE.SECTION_DIVIDER_FILL,
    SHEET_COLOR_PALETTE.PASSED_HEADER_FILL,
    SHEET_COLOR_PALETTE.FAILED_HEADER_FILL,
    SHEET_COLOR_PALETTE.PASSED_CELL_FILL,
    SHEET_COLOR_PALETTE.PENDING_CELL_FILL,
    SHEET_COLOR_PALETTE.FAILED_CELL_FILL,
    SHEET_COLOR_PALETTE.HEADER_LIGHT_BLUE_FILL,
    SHEET_COLOR_PALETTE.REPORT_TITLE_FILL,
    SHEET_COLOR_PALETTE.GRAY_HEADER_FILL,
    SHEET_COLOR_PALETTE.TOTAL_PERCENT_FILL,
    SHEET_COLOR_PALETTE.REJECTED_CELL_FILL,
    SHEET_COLOR_PALETTE.NA_CELL_FILL,
    SHEET_COLOR_PALETTE.TYPE_GUI_FILL,
    SHEET_COLOR_PALETTE.TYPE_NORMAL_FILL,
    SHEET_COLOR_PALETTE.TYPE_ABNORMAL_FILL,
    SHEET_COLOR_PALETTE.TYPE_BOUNDARY_FILL,
    SHEET_COLOR_PALETTE.PRIORITY_HIGH_FILL,
    SHEET_COLOR_PALETTE.PRIORITY_MEDIUM_FILL,
    SHEET_COLOR_PALETTE.PRIORITY_LOW_FILL
  ];

  const fillsXml = fillColors.map((color, index) => {
    if (index === 0) {
      return '<fill><patternFill patternType="none"/></fill>';
    }
    if (index === 1) {
      return '<fill><patternFill patternType="gray125"/></fill>';
    }
    return `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/></patternFill></fill>`;
  }).join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy/mm/dd"/></numFmts>',
    '<fonts count="2">',
    '<font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font>',
    '</fonts>',
    `<fills count="${fillColors.length}">${fillsXml}</fills>`,
    '<borders count="2">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    `<border><left style="thin"><color rgb="${SHEET_COLOR_PALETTE.BORDER_GRAY}"/></left><right style="thin"><color rgb="${SHEET_COLOR_PALETTE.BORDER_GRAY}"/></right><top style="thin"><color rgb="${SHEET_COLOR_PALETTE.BORDER_GRAY}"/></top><bottom style="thin"><color rgb="${SHEET_COLOR_PALETTE.BORDER_GRAY}"/></bottom><diagonal/></border>`,
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="29">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="164" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="1" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>',
    '<xf numFmtId="9" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="9" fontId="1" fillId="13" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="14" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="15" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="16" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="17" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="18" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="19" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="20" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="21" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="22" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>',
    '</cellXfs>',
    '</styleSheet>'
  ].join('');
}

function buildWorksheetXml(sheetModel) {
  const colsXml = sheetModel.columnWidths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  ).join('');

  const rowsXml = [];
  for (let rowIndex = 1; rowIndex <= sheetModel.rowCount; rowIndex += 1) {
    const rowCellsXml = [];
    for (let columnIndex = 1; columnIndex <= sheetModel.columnCount; columnIndex += 1) {
      const cell = sheetModel.cells.get(buildCellKey(rowIndex, columnIndex));
      if (cell) {
        rowCellsXml.push(buildCellXml(rowIndex, columnIndex, cell));
      }
    }

    if (rowCellsXml.length > 0) {
      const customHeight = sheetModel.rowHeights.get(rowIndex);
      const heightAttribute = customHeight ? ` ht="${customHeight}" customHeight="1"` : '';
      rowsXml.push(`<row r="${rowIndex}"${heightAttribute}>${rowCellsXml.join('')}</row>`);
    }
  }

  const mergesXml = sheetModel.merges.length > 0
    ? `<mergeCells count="${sheetModel.merges.length}">${sheetModel.merges.map((merge) =>
        `<mergeCell ref="${toColumnLetter(merge.startCol)}${merge.startRow}:${toColumnLetter(merge.endCol)}${merge.endRow}"/>`
      ).join('')}</mergeCells>`
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheetModel.frozenRows}" topLeftCell="A${sheetModel.frozenRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`,
    `<cols>${colsXml}</cols>`,
    `<sheetData>${rowsXml.join('')}</sheetData>`,
    mergesXml,
    '</worksheet>'
  ].join('');
}

function buildCellXml(rowIndex, columnIndex, cell) {
  const cellReference = `${toColumnLetter(columnIndex)}${rowIndex}`;
  const styleIndex = STYLE_INDEX_BY_KEY[cell.styleKey] ?? 0;

  if (cell.formula) {
    const typeAttribute = cell.dataType === 'string' ? ' t="str"' : '';
    const cachedElement = cell.cachedValue !== undefined
      ? `<v>${escapeXmlText(String(cell.cachedValue))}</v>`
      : '';
    return `<c r="${cellReference}" s="${styleIndex}"${typeAttribute}><f>${escapeXmlText(cell.formula)}</f>${cachedElement}</c>`;
  }

  const textValue = cell.value !== undefined ? String(cell.value) : '';
  return `<c r="${cellReference}" s="${styleIndex}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlText(textValue)}</t></is></c>`;
}

function toColumnLetter(columnIndex) {
  let current = columnIndex;
  let letters = '';
  while (current > 0) {
    const remainder = (current - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    current = Math.floor((current - 1) / 26);
  }
  return letters;
}

function escapeXmlText(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlAttribute(text) {
  return escapeXmlText(text).replace(/"/g, '&quot;');
}
