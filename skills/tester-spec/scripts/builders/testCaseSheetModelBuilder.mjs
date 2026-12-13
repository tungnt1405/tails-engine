import {
  TABLE_COLUMN_HEADERS,
  TABLE_COLUMN_WIDTHS,
  API_TABLE_COLUMN_HEADERS,
  API_TABLE_COLUMN_WIDTHS,
  SHEET_LAYOUT_ROWS
} from '../constants/testCaseSheetSpecification.mjs';
import {
  buildRecordOfChangeSheet,
  buildTestReportSheet
} from './reportSheetsBuilder.mjs';

export function buildWorkbookModel(normalizedWorkbookInput, options = {}) {
  const testSheetModels = normalizedWorkbookInput.sheets.map(buildSingleSheetModel);
  if (options.withReport) {
    const recordSheet = buildRecordOfChangeSheet(normalizedWorkbookInput);
    const reportSheet = buildTestReportSheet(normalizedWorkbookInput, testSheetModels);
    return {
      sheets: [recordSheet, reportSheet, ...testSheetModels]
    };
  }
  return {
    sheets: testSheetModels
  };
}

function buildSingleSheetModel(sheetInput) {
  const layoutType = sheetInput.layoutType || sheetInput.sheetType;
  if (layoutType === 'api') {
    return buildApiSheetModel(sheetInput);
  }
  return buildUiSheetModel(sheetInput);
}

function buildUiSheetModel(sheetInput) {
  const cells = new Map();
  const merges = [];
  const rowHeights = new Map();
  const totalColumns = TABLE_COLUMN_HEADERS.length; // 19

  populateSharedHeaderSection(cells, merges, rowHeights, sheetInput, totalColumns);
  populateUiTableHeaderRow(cells, rowHeights);

  let currentRow = SHEET_LAYOUT_ROWS.UI_FIRST_DATA_ROW;
  let totalCaseRows = 0;

  if (sheetInput.guiCases.length > 0) {
    populateSectionDividerRow(cells, merges, rowHeights, currentRow, 'GUI', totalColumns);
    currentRow += 1;
    const guiStartRow = currentRow;

    for (const testCase of sheetInput.guiCases) {
      totalCaseRows += 1;
      populateUiTestCaseRow(cells, rowHeights, currentRow, totalCaseRows, testCase);
      currentRow += 1;
    }

    appendVerticalGroupMerges(merges, cells, guiStartRow, currentRow - 1);
  }

  if (sheetInput.functionCases.length > 0) {
    populateSectionDividerRow(cells, merges, rowHeights, currentRow, 'Function', totalColumns);
    currentRow += 1;
    const functionStartRow = currentRow;

    for (const testCase of sheetInput.functionCases) {
      totalCaseRows += 1;
      populateUiTestCaseRow(cells, rowHeights, currentRow, totalCaseRows, testCase);
      currentRow += 1;
    }

    appendVerticalGroupMerges(merges, cells, functionStartRow, currentRow - 1);
  }

  const firstDataRow = SHEET_LAYOUT_ROWS.UI_FIRST_DATA_ROW;
  const lastDataRow = Math.max(currentRow - 1, firstDataRow);
  populateUiSummaryFormulas(cells, firstDataRow, lastDataRow);

  return {
    sheetName: sheetInput.sheetName,
    frozenRows: SHEET_LAYOUT_ROWS.UI_FROZEN_ROW_COUNT,
    columnWidths: TABLE_COLUMN_WIDTHS,
    rowCount: lastDataRow,
    columnCount: totalColumns,
    cells,
    merges,
    rowHeights
  };
}

function buildApiSheetModel(sheetInput) {
  const cells = new Map();
  const merges = [];
  const rowHeights = new Map();
  const totalColumns = API_TABLE_COLUMN_HEADERS.length; // 17

  populateSharedHeaderSection(cells, merges, rowHeights, sheetInput, totalColumns);
  populateApiTableHeaderRows(cells, merges, rowHeights);

  let currentRow = SHEET_LAYOUT_ROWS.API_FIRST_DATA_ROW;
  let totalCaseRows = 0;

  for (const apiCase of sheetInput.apiCases) {
    totalCaseRows += 1;
    populateApiTestCaseRow(cells, rowHeights, currentRow, totalCaseRows, apiCase);
    currentRow += 1;
  }

  const firstDataRow = SHEET_LAYOUT_ROWS.API_FIRST_DATA_ROW;
  const lastDataRow = Math.max(currentRow - 1, firstDataRow);
  populateApiSummaryFormulas(cells, firstDataRow, lastDataRow);

  return {
    sheetName: sheetInput.sheetName,
    frozenRows: SHEET_LAYOUT_ROWS.API_FROZEN_ROW_COUNT,
    columnWidths: API_TABLE_COLUMN_WIDTHS,
    rowCount: lastDataRow,
    columnCount: totalColumns,
    cells,
    merges,
    rowHeights
  };
}

function populateSharedHeaderSection(cells, merges, rowHeights, sheetInput, totalColumns) {
  for (let r = 1; r <= 4; r += 1) {
    rowHeights.set(r, 20);
  }
  rowHeights.set(5, 22);
  rowHeights.set(6, 22);
  rowHeights.set(7, 20);
  rowHeights.set(8, 20);

  // Rows 1-3: Left (cols 1-2 label, 3-6 value), Right (cols 7-8 label, 9..totalColumns value)
  const metadataRows = [
    { row: 1, leftLabel: 'Test Level', leftValue: sheetInput.testLevel, leftStyle: 'summaryValue', rightLabel: 'Function/Module', rightValue: sheetInput.moduleName, rightStyle: 'summaryValue' },
    { row: 2, leftLabel: 'Creator', leftValue: sheetInput.creator, leftStyle: 'summaryValue', rightLabel: 'Create date', rightValue: sheetInput.createDate, rightStyle: 'summaryDate' },
    { row: 3, leftLabel: 'Reviewer', leftValue: sheetInput.reviewer, leftStyle: 'summaryValue', rightLabel: 'Review date', rightValue: sheetInput.reviewDate, rightStyle: 'summaryDate' }
  ];

  for (const meta of metadataRows) {
    setMergedBox(cells, merges, meta.row, 1, meta.row, 2, meta.leftLabel, 'summaryLabel');
    setMergedBox(cells, merges, meta.row, 3, meta.row, 6, meta.leftValue, meta.leftStyle);
    setMergedBox(cells, merges, meta.row, 7, meta.row, 8, meta.rightLabel, 'summaryLabel');
    setMergedBox(cells, merges, meta.row, 9, meta.row, totalColumns, meta.rightValue, meta.rightStyle);
  }

  // Row 4: Test environment
  setMergedBox(cells, merges, 4, 1, 4, 2, 'Test environment', 'summaryLabel');
  setMergedBox(cells, merges, 4, 3, 4, totalColumns, sheetInput.testEnvironment, 'summaryValue');

  // Row 5: Classification (cols 1-7) | Test Result (cols 8..totalColumns)
  setMergedBox(cells, merges, 5, 1, 5, 7, 'Classification', 'summaryMetricHeader');
  setMergedBox(cells, merges, 5, 8, 5, totalColumns, 'Test Result', 'summaryMetricHeader');

  // Row 6: Sub-headers
  setMergedBox(cells, merges, 6, 1, 6, 3, 'Round', 'summaryMetricHeader');
  setCell(cells, 6, 4, { value: 'Normal', styleKey: 'summaryMetricHeader' });
  setCell(cells, 6, 5, { value: 'Abnormal', styleKey: 'summaryMetricHeader' });
  setCell(cells, 6, 6, { value: 'Boundary', styleKey: 'summaryMetricHeader' });
  setCell(cells, 6, 7, { value: 'Total', styleKey: 'summaryMetricHeader' });
  setMergedBox(cells, merges, 6, 8, 6, 9, 'Pass', 'summaryPassedHeader');
  setMergedBox(cells, merges, 6, 10, 6, 11, 'Fail', 'summaryFailedHeader');
  setMergedBox(cells, merges, 6, 12, 6, 13, 'Untested', 'summaryMetricHeader');
  setMergedBox(cells, merges, 6, 14, 6, 15, 'N/A', 'summaryMetricHeader');
  setMergedBox(cells, merges, 6, 16, 6, totalColumns, 'Total', 'summaryMetricHeader');

  // Rows 7-8: Round 1 & Round 2 labels + merge shells
  for (const [rowIdx, roundName] of [[7, 'Round 1'], [8, 'Round 2']]) {
    setMergedBox(cells, merges, rowIdx, 1, rowIdx, 3, roundName, 'summaryValue');
    merges.push({ startRow: rowIdx, startCol: 8, endRow: rowIdx, endCol: 9 });
    merges.push({ startRow: rowIdx, startCol: 10, endRow: rowIdx, endCol: 11 });
    merges.push({ startRow: rowIdx, startCol: 12, endRow: rowIdx, endCol: 13 });
    merges.push({ startRow: rowIdx, startCol: 14, endRow: rowIdx, endCol: 15 });
    merges.push({ startRow: rowIdx, startCol: 16, endRow: rowIdx, endCol: totalColumns });
  }
}

function populateUiSummaryFormulas(cells, firstRow, lastRow) {
  const normalCount = countMatchingValues(cells, firstRow, lastRow, 10, ['normal case', 'gui']);
  const abnormalCount = countMatchingValues(cells, firstRow, lastRow, 10, ['abnormal case']);
  const boundaryCount = countMatchingValues(cells, firstRow, lastRow, 10, ['boundary', 'boundary case']);
  const totalClass = normalCount + abnormalCount + boundaryCount;

  const passCount = countMatchingValues(cells, firstRow, lastRow, 12, ['passed', 'pass']);
  const failCount = countMatchingValues(cells, firstRow, lastRow, 12, ['failed', 'fail']);
  const untestedCount = countMatchingValues(cells, firstRow, lastRow, 12, ['pending', 'untested']);
  const naCount = countMatchingValues(cells, firstRow, lastRow, 12, ['n/a']);
  const totalResult = passCount + failCount + untestedCount + naCount;

  // Round 1 (Row 7) & Round 2 (Row 8)
  for (const rowIdx of [7, 8]) {
    setCell(cells, rowIdx, 4, {
      formula: `COUNTIF($J$${firstRow}:$J$${lastRow},"Normal case")+COUNTIF($J$${firstRow}:$J$${lastRow},"GUI")`,
      cachedValue: normalCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 5, {
      formula: `COUNTIF($J$${firstRow}:$J$${lastRow},"Abnormal case")`,
      cachedValue: abnormalCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 6, {
      formula: `COUNTIF($J$${firstRow}:$J$${lastRow},"Boundary")+COUNTIF($J$${firstRow}:$J$${lastRow},"Boundary case")`,
      cachedValue: boundaryCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 7, {
      formula: `SUM(D${rowIdx}:F${rowIdx})`,
      cachedValue: totalClass,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });

    const isRound1 = rowIdx === 7;
    const pVal = isRound1 ? passCount : 0;
    const fVal = isRound1 ? failCount : 0;
    const uVal = isRound1 ? untestedCount : 0;
    const nVal = isRound1 ? naCount : 0;
    const tVal = isRound1 ? totalResult : 0;

    setSummaryResultRow(cells, rowIdx, 12, firstRow, lastRow, {
      passCount: pVal,
      failCount: fVal,
      untestedCount: uVal,
      naCount: nVal,
      totalResult: tVal,
      active: isRound1,
      totalColumns: TABLE_COLUMN_HEADERS.length
    });
  }
}

function populateApiSummaryFormulas(cells, firstRow, lastRow) {
  const normalCount = countMatchingValues(cells, firstRow, lastRow, 7, ['n']);
  const abnormalCount = countMatchingValues(cells, firstRow, lastRow, 7, ['a']);
  const boundaryCount = countMatchingValues(cells, firstRow, lastRow, 7, ['b']);
  const totalClass = normalCount + abnormalCount + boundaryCount;

  const roundConfigs = [
    { rowIdx: 7, resultCol: 8 },  // Round 1 -> Col H
    { rowIdx: 8, resultCol: 13 }  // Round 2 -> Col M
  ];

  for (const { rowIdx, resultCol } of roundConfigs) {
    setCell(cells, rowIdx, 4, {
      formula: `COUNTIF($G$${firstRow}:$G$${lastRow},"N")`,
      cachedValue: normalCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 5, {
      formula: `COUNTIF($G$${firstRow}:$G$${lastRow},"A")`,
      cachedValue: abnormalCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 6, {
      formula: `COUNTIF($G$${firstRow}:$G$${lastRow},"B")`,
      cachedValue: boundaryCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCell(cells, rowIdx, 7, {
      formula: `SUM(D${rowIdx}:F${rowIdx})`,
      cachedValue: totalClass,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });

    const passCount = countMatchingValues(cells, firstRow, lastRow, resultCol, ['pass', 'passed']);
    const failCount = countMatchingValues(cells, firstRow, lastRow, resultCol, ['fail', 'failed']);
    const untestedCount = countMatchingValues(cells, firstRow, lastRow, resultCol, ['untested', 'pending']);
    const naCount = countMatchingValues(cells, firstRow, lastRow, resultCol, ['n/a']);
    const totalResult = passCount + failCount + untestedCount + naCount;

    setSummaryResultRow(cells, rowIdx, resultCol, firstRow, lastRow, {
      passCount,
      failCount,
      untestedCount,
      naCount,
      totalResult,
      active: true,
      totalColumns: API_TABLE_COLUMN_HEADERS.length
    });
  }
}

function setSummaryResultRow(cells, rowIdx, resultColIndex, firstRow, lastRow, stats) {
  const colLetter = String.fromCharCode(64 + resultColIndex);
  if (stats.active) {
    setCellWithBorderFill(cells, rowIdx, 8, 9, {
      formula: `COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Pass")+COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Passed")`,
      cachedValue: stats.passCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCellWithBorderFill(cells, rowIdx, 10, 11, {
      formula: `COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Fail")+COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Failed")`,
      cachedValue: stats.failCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCellWithBorderFill(cells, rowIdx, 12, 13, {
      formula: `COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Untested")+COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"Pending")`,
      cachedValue: stats.untestedCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCellWithBorderFill(cells, rowIdx, 14, 15, {
      formula: `COUNTIF($${colLetter}$${firstRow}:$${colLetter}$${lastRow},"N/A")`,
      cachedValue: stats.naCount,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
    setCellWithBorderFill(cells, rowIdx, 16, stats.totalColumns, {
      formula: `SUM(H${rowIdx}:O${rowIdx})`,
      cachedValue: stats.totalResult,
      dataType: 'number',
      styleKey: 'summaryNumber'
    });
  } else {
    setCellWithBorderFill(cells, rowIdx, 8, 9, { value: '', styleKey: 'summaryNumber' });
    setCellWithBorderFill(cells, rowIdx, 10, 11, { value: '', styleKey: 'summaryNumber' });
    setCellWithBorderFill(cells, rowIdx, 12, 13, { value: '', styleKey: 'summaryNumber' });
    setCellWithBorderFill(cells, rowIdx, 14, 15, { value: '', styleKey: 'summaryNumber' });
    setCellWithBorderFill(cells, rowIdx, 16, stats.totalColumns, { value: '', styleKey: 'summaryNumber' });
  }
}

function setCellWithBorderFill(cells, rowIdx, startCol, endCol, primarySpec) {
  setCell(cells, rowIdx, startCol, primarySpec);
  for (let col = startCol + 1; col <= endCol; col += 1) {
    setCell(cells, rowIdx, col, { value: '', styleKey: primarySpec.styleKey });
  }
}

function setMergedBox(cells, merges, startRow, startCol, endRow, endCol, value, styleKey) {
  setCell(cells, startRow, startCol, { value, styleKey });
  for (let r = startRow; r <= endRow; r += 1) {
    for (let c = startCol; c <= endCol; c += 1) {
      if (r === startRow && c === startCol) continue;
      setCell(cells, r, c, { value: '', styleKey });
    }
  }
  if (endRow > startRow || endCol > startCol) {
    merges.push({ startRow, startCol, endRow, endCol });
  }
}

function populateUiTableHeaderRow(cells, rowHeights) {
  rowHeights.set(SHEET_LAYOUT_ROWS.UI_TABLE_HEADER_ROW, 26);
  TABLE_COLUMN_HEADERS.forEach((headerText, index) => {
    setCell(cells, SHEET_LAYOUT_ROWS.UI_TABLE_HEADER_ROW, index + 1, {
      value: headerText,
      styleKey: 'tableHeader'
    });
  });
}

function populateApiTableHeaderRows(cells, merges, rowHeights) {
  const topRow = SHEET_LAYOUT_ROWS.API_ROUND_HEADER_ROW;
  const subRow = SHEET_LAYOUT_ROWS.API_SUB_HEADER_ROW;
  rowHeights.set(topRow, 22);
  rowHeights.set(subRow, 26);

  // Cols 1..7 merge vertically across rows 10..11
  for (let col = 1; col <= 7; col += 1) {
    setMergedBox(cells, merges, topRow, col, subRow, col, API_TABLE_COLUMN_HEADERS[col - 1], 'tableHeader');
  }

  // Round 1 (cols 8..12) and Round 2 (cols 13..17)
  setMergedBox(cells, merges, topRow, 8, topRow, 12, 'Round 1', 'tableHeader');
  setMergedBox(cells, merges, topRow, 13, topRow, 17, 'Round 2', 'tableHeader');

  for (let col = 8; col <= 17; col += 1) {
    setCell(cells, subRow, col, {
      value: API_TABLE_COLUMN_HEADERS[col - 1],
      styleKey: 'tableHeader'
    });
  }
}

function populateSectionDividerRow(cells, merges, rowHeights, rowIndex, sectionTitle, totalColumns) {
  rowHeights.set(rowIndex, 22);
  setCell(cells, rowIndex, 2, { value: sectionTitle, styleKey: 'sectionDivider' });
  for (let columnIndex = 1; columnIndex <= totalColumns; columnIndex += 1) {
    if (columnIndex !== 2) {
      setCell(cells, rowIndex, columnIndex, { value: '', styleKey: 'sectionDivider' });
    }
  }
  merges.push({ startRow: rowIndex, startCol: 2, endRow: rowIndex, endCol: totalColumns });
}

function populateUiTestCaseRow(cells, rowHeights, rowIndex, sequenceNumber, testCase) {
  const rowOffset = rowIndex - sequenceNumber;
  setCell(cells, rowIndex, 1, {
    formula: `"TC-"&ROW()-${rowOffset}`,
    cachedValue: `TC-${sequenceNumber}`,
    dataType: 'string',
    styleKey: 'dataCenter'
  });

  const rowValues = [
    testCase.screenFunction,
    testCase.bigItem,
    testCase.mediumItem,
    testCase.testObject,
    testCase.preCondition,
    testCase.testData,
    testCase.steps,
    testCase.expectedResult,
    testCase.testCaseType,
    testCase.priority,
    testCase.chrome,
    testCase.firefox,
    testCase.safariPc,
    testCase.safariIos,
    testCase.chromeAndroid,
    testCase.executedDate,
    testCase.tester,
    testCase.note
  ];

  let maxLineCount = 1;
  rowValues.forEach((cellValue, offset) => {
    const columnIndex = offset + 2;
    const styleKey = resolveUiDataCellStyleKey(columnIndex, cellValue);
    setCell(cells, rowIndex, columnIndex, { value: cellValue, styleKey });

    const lineCount = String(cellValue).split(/\r?\n/).length;
    if (lineCount > maxLineCount) {
      maxLineCount = lineCount;
    }
  });

  rowHeights.set(rowIndex, Math.max(22, maxLineCount * 16 + 6));
}

function populateApiTestCaseRow(cells, rowHeights, rowIndex, sequenceNumber, apiCase) {
  const rowOffset = rowIndex - sequenceNumber;
  setCell(cells, rowIndex, 1, {
    formula: `ROW()-${rowOffset}`,
    cachedValue: sequenceNumber,
    dataType: 'number',
    styleKey: 'dataCenter'
  });

  const rowValues = [
    apiCase.reqId,
    apiCase.description,
    apiCase.preCondition,
    apiCase.steps,
    apiCase.expectedResult,
    apiCase.type,
    apiCase.round1.result,
    apiCase.round1.actualResult,
    apiCase.round1.pic,
    apiCase.round1.confirmDate,
    apiCase.round1.bugId,
    apiCase.round2.result,
    apiCase.round2.actualResult,
    apiCase.round2.pic,
    apiCase.round2.confirmDate,
    apiCase.round2.bugId
  ];

  let maxLineCount = 1;
  rowValues.forEach((cellValue, offset) => {
    const columnIndex = offset + 2;
    const styleKey = resolveApiDataCellStyleKey(columnIndex, cellValue);
    setCell(cells, rowIndex, columnIndex, { value: cellValue, styleKey });

    const lineCount = String(cellValue).split(/\r?\n/).length;
    if (lineCount > maxLineCount) {
      maxLineCount = lineCount;
    }
  });

  rowHeights.set(rowIndex, Math.max(24, maxLineCount * 15 + 8));
}

function resolveUiDataCellStyleKey(columnIndex, cellValue) {
  if (columnIndex >= 12 && columnIndex <= 16) {
    return resolveStatusStyleKey(cellValue) || 'dataCenter';
  }
  if (columnIndex === 10) {
    return resolveTestCaseTypeStyleKey(cellValue) || 'dataCenter';
  }
  if (columnIndex === 11) {
    return resolvePriorityStyleKey(cellValue) || 'dataCenter';
  }
  if (columnIndex === 17) {
    return 'dataCenter';
  }
  return 'dataLeft';
}

function resolveApiDataCellStyleKey(columnIndex, cellValue) {
  if (columnIndex === 8 || columnIndex === 13) {
    return resolveStatusStyleKey(cellValue) || 'dataCenter';
  }
  if (columnIndex === 7) {
    return resolveTestCaseTypeStyleKey(cellValue) || 'dataCenter';
  }
  if (columnIndex === 2 || columnIndex === 10 || columnIndex === 11 || columnIndex === 12 || columnIndex === 15 || columnIndex === 16 || columnIndex === 17) {
    return 'dataCenter';
  }
  return 'dataLeft';
}

function resolveStatusStyleKey(cellValue) {
  const normalizedStatus = String(cellValue).trim().toLowerCase();
  if (normalizedStatus === 'passed' || normalizedStatus === 'pass') {
    return 'statusPassed';
  }
  if (normalizedStatus === 'pending' || normalizedStatus === 'untested') {
    return 'statusPending';
  }
  if (normalizedStatus === 'failed' || normalizedStatus === 'fail') {
    return 'statusFailed';
  }
  if (normalizedStatus === 'reject' || normalizedStatus === 'rejected') {
    return 'statusRejected';
  }
  if (normalizedStatus === 'n/a') {
    return 'statusNa';
  }
  return null;
}

function resolveTestCaseTypeStyleKey(cellValue) {
  const normalizedType = String(cellValue).trim().toLowerCase();
  if (normalizedType === 'gui') {
    return 'typeGui';
  }
  if (normalizedType === 'normal case' || normalizedType === 'normal' || normalizedType === 'n') {
    return 'typeNormal';
  }
  if (normalizedType === 'abnormal case' || normalizedType === 'abnormal' || normalizedType === 'a') {
    return 'typeAbnormal';
  }
  if (normalizedType === 'boundary' || normalizedType === 'boundary case' || normalizedType === 'b') {
    return 'typeBoundary';
  }
  return null;
}

function resolvePriorityStyleKey(cellValue) {
  const normalizedPriority = String(cellValue).trim().toLowerCase();
  if (normalizedPriority === 'high') {
    return 'priorityHigh';
  }
  if (normalizedPriority === 'medium') {
    return 'priorityMedium';
  }
  if (normalizedPriority === 'low') {
    return 'priorityLow';
  }
  return null;
}

function appendVerticalGroupMerges(merges, cells, startRow, endRow) {
  if (endRow <= startRow) {
    return;
  }

  [2, 3, 4].forEach((columnIndex) => {
    let runStartRow = startRow;
    let runValue = getCellValue(cells, startRow, columnIndex);

    for (let rowIndex = startRow + 1; rowIndex <= endRow; rowIndex += 1) {
      const currentValue = getCellValue(cells, rowIndex, columnIndex);
      const canContinueSameRun = currentValue !== '' && currentValue === runValue &&
        (columnIndex === 2 || getCellValue(cells, rowIndex, columnIndex - 1) === getCellValue(cells, runStartRow, columnIndex - 1));

      if (!canContinueSameRun) {
        if (runValue !== '' && rowIndex - 1 > runStartRow) {
          merges.push({ startRow: runStartRow, startCol: columnIndex, endRow: rowIndex - 1, endCol: columnIndex });
        }
        runStartRow = rowIndex;
        runValue = currentValue;
      }
    }

    if (runValue !== '' && endRow > runStartRow) {
      merges.push({ startRow: runStartRow, startCol: columnIndex, endRow: endRow, endCol: columnIndex });
    }
  });
}

function countMatchingValues(cells, startRow, endRow, columnIndex, acceptedLowerValues) {
  let matchCount = 0;
  for (let rowIndex = startRow; rowIndex <= endRow; rowIndex += 1) {
    const val = getCellValue(cells, rowIndex, columnIndex).trim().toLowerCase();
    if (acceptedLowerValues.includes(val)) {
      matchCount += 1;
    }
  }
  return matchCount;
}

function setCell(cells, rowIndex, columnIndex, cellSpec) {
  cells.set(buildCellKey(rowIndex, columnIndex), cellSpec);
}

function getCellValue(cells, rowIndex, columnIndex) {
  const cell = cells.get(buildCellKey(rowIndex, columnIndex));
  if (!cell) {
    return '';
  }
  if (cell.cachedValue !== undefined) {
    return String(cell.cachedValue);
  }
  return cell.value !== undefined ? String(cell.value) : '';
}

export function buildCellKey(rowIndex, columnIndex) {
  return `${rowIndex}:${columnIndex}`;
}
