import { buildCellKey } from './testCaseSheetModelBuilder.mjs';

export function buildRecordOfChangeSheet(normalizedInput) {
  const cells = new Map();
  const merges = [];
  const rowHeights = new Map();
  const columnWidths = [8, 16, 12, 22, 36, 20, 20];

  rowHeights.set(1, 24);
  rowHeights.set(2, 22);

  setCell(cells, 1, 1, { value: 'RECORD OF CHANGE', styleKey: 'reportPlainBold' });

  const headers = ['No', 'Effective Date', 'Version', 'PIC', 'Change Description', 'Reviewer', 'Approver'];
  headers.forEach((h, idx) => {
    setCell(cells, 2, idx + 1, { value: h, styleKey: 'grayHeader' });
  });

  const entries = Array.isArray(normalizedInput.changeHistory) && normalizedInput.changeHistory.length > 0
    ? normalizedInput.changeHistory
    : [
        {
          effectiveDate: normalizedInput.executedDate,
          version: '1.0',
          pic: normalizedInput.tester,
          description: 'Create New',
          reviewer: normalizedInput.reviewer,
          approver: normalizedInput.approver
        }
      ];

  entries.forEach((entry, index) => {
    const row = 3 + index;
    rowHeights.set(row, 20);
    setCell(cells, row, 1, { value: index + 1, styleKey: 'dataCenter' });
    setCell(cells, row, 2, { value: entry.effectiveDate || normalizedInput.executedDate, styleKey: 'summaryDate' });
    setCell(cells, row, 3, { value: entry.version || '1.0', styleKey: 'dataCenter' });
    setCell(cells, row, 4, { value: entry.pic || normalizedInput.tester, styleKey: 'dataLeft' });
    setCell(cells, row, 5, { value: entry.description || 'Create New', styleKey: 'dataLeft' });
    setCell(cells, row, 6, { value: entry.reviewer || normalizedInput.reviewer || '', styleKey: 'dataLeft' });
    setCell(cells, row, 7, { value: entry.approver || normalizedInput.approver || '', styleKey: 'dataLeft' });
  });

  return {
    sheetName: 'Record of change',
    frozenRows: 2,
    columnWidths,
    rowCount: 2 + entries.length,
    columnCount: headers.length,
    cells,
    merges,
    rowHeights
  };
}

export function buildTestReportSheet(normalizedInput, testSheetModels) {
  const cells = new Map();
  const merges = [];
  const rowHeights = new Map();
  const columnWidths = [8, 28, 12, 12, 12, 12, 12, 12, 12, 12, 15];
  const totalColumns = columnWidths.length;

  rowHeights.set(1, 28);
  rowHeights.set(3, 20);
  rowHeights.set(4, 20);
  rowHeights.set(6, 22);
  rowHeights.set(7, 22);

  const reportTitle = normalizedInput.testLevel
    ? `${normalizedInput.testLevel} Report`
    : 'Test Report';
  setMergedBox(cells, merges, 1, 1, 1, totalColumns, reportTitle, 'reportTitle');

  // Row 3: Project Name | Project Manager
  setCell(cells, 3, 1, { value: 'Project Name', styleKey: 'summaryLabel' });
  setMergedBox(cells, merges, 3, 2, 3, 5, normalizedInput.projectName || testSheetModels[0]?.sheetName || '', 'summaryValue');
  setMergedBox(cells, merges, 3, 6, 3, 7, 'Project Manager', 'summaryLabel');
  setMergedBox(cells, merges, 3, 8, 3, totalColumns, normalizedInput.projectManager || '', 'summaryValue');

  // Row 4: PIC | Create date
  setCell(cells, 4, 1, { value: 'PIC', styleKey: 'summaryLabel' });
  setCell(cells, 4, 2, {
    formula: "'Record of change'!D3",
    cachedValue: normalizedInput.tester || '',
    dataType: 'string',
    styleKey: 'summaryValue'
  });
  for (let c = 3; c <= 5; c += 1) {
    setCell(cells, 4, c, { value: '', styleKey: 'summaryValue' });
  }
  merges.push({ startRow: 4, startCol: 2, endRow: 4, endCol: 5 });

  setMergedBox(cells, merges, 4, 6, 4, 7, 'Create date', 'summaryLabel');
  setMergedBox(cells, merges, 4, 8, 4, totalColumns, normalizedInput.executedDate || '', 'summaryDate');

  // Row 6-7: Table Header
  setMergedBox(cells, merges, 6, 1, 7, 1, '#', 'summaryMetricHeader');
  setMergedBox(cells, merges, 6, 2, 7, 2, 'Function Name', 'summaryMetricHeader');
  setMergedBox(cells, merges, 6, 3, 6, 5, 'Test Case Classification', 'summaryMetricHeader');
  setCell(cells, 7, 3, { value: 'Normal', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 4, { value: 'Abnormal', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 5, { value: 'Boundary', styleKey: 'summaryMetricHeader' });
  setMergedBox(cells, merges, 6, 6, 7, 6, 'Total', 'summaryMetricHeader');
  setMergedBox(cells, merges, 6, 7, 6, 11, 'Test result', 'summaryMetricHeader');
  setCell(cells, 7, 7, { value: 'Pass', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 8, { value: 'Fail', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 9, { value: 'Untested', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 10, { value: 'N/A', styleKey: 'summaryMetricHeader' });
  setCell(cells, 7, 11, { value: 'Progress (%)', styleKey: 'summaryMetricHeader' });

  let currentRow = 8;

  for (const roundInfo of [
    { label: 'Round 1', sourceRow: 7 },
    { label: 'Round 2', sourceRow: 8 }
  ]) {
    rowHeights.set(currentRow, 20);
    setCell(cells, currentRow, 1, { value: roundInfo.label, styleKey: 'reportPlainBold' });
    currentRow += 1;

    const startRow = currentRow;
    let sumNormal = 0;
    let sumAbnormal = 0;
    let sumBoundary = 0;
    let sumTotal = 0;
    let sumPass = 0;
    let sumFail = 0;
    let sumUntested = 0;
    let sumNa = 0;

    testSheetModels.forEach((sheetModel, idx) => {
      rowHeights.set(currentRow, 20);
      const stats = readSheetRoundStats(sheetModel, roundInfo.sourceRow);
      const totalExecuted = stats.pass + stats.fail + stats.na;
      const progress = stats.total > 0 ? totalExecuted / stats.total : 0;

      sumNormal += stats.normal;
      sumAbnormal += stats.abnormal;
      sumBoundary += stats.boundary;
      sumTotal += stats.total;
      sumPass += stats.pass;
      sumFail += stats.fail;
      sumUntested += stats.untested;
      sumNa += stats.na;

      setCell(cells, currentRow, 1, { value: idx + 1, styleKey: 'dataCenter' });
      setCell(cells, currentRow, 2, { value: sheetModel.sheetName, styleKey: 'dataLeft' });

      const indirectCols = [
        { col: 3, srcCol: 'D', cached: stats.normal },
        { col: 4, srcCol: 'E', cached: stats.abnormal },
        { col: 5, srcCol: 'F', cached: stats.boundary },
        { col: 6, srcCol: 'G', cached: stats.total },
        { col: 7, srcCol: 'H', cached: stats.pass },
        { col: 8, srcCol: 'J', cached: stats.fail },
        { col: 9, srcCol: 'L', cached: stats.untested },
        { col: 10, srcCol: 'N', cached: stats.na }
      ];

      for (const item of indirectCols) {
        setCell(cells, currentRow, item.col, {
          formula: `INDIRECT("'"&$B${currentRow}&"'!${item.srcCol}${roundInfo.sourceRow}",TRUE)`,
          cachedValue: item.cached,
          dataType: 'number',
          styleKey: 'dataCenter'
        });
      }

      setCell(cells, currentRow, 11, {
        formula: `IF(F${currentRow}=0,0,(G${currentRow}+H${currentRow}+J${currentRow})/F${currentRow})`,
        cachedValue: progress,
        dataType: 'number',
        styleKey: 'summaryPercent'
      });

      currentRow += 1;
    });

    const endRow = currentRow - 1;
    rowHeights.set(currentRow, 22);
    setCell(cells, currentRow, 1, { value: '', styleKey: 'summaryMetricHeader' });
    setCell(cells, currentRow, 2, { value: 'Total', styleKey: 'summaryMetricHeader' });

    const totalMappings = [
      { col: 3, letter: 'C', val: sumNormal },
      { col: 4, letter: 'D', val: sumAbnormal },
      { col: 5, letter: 'E', val: sumBoundary },
      { col: 6, letter: 'F', val: sumTotal },
      { col: 7, letter: 'G', val: sumPass },
      { col: 8, letter: 'H', val: sumFail },
      { col: 9, letter: 'I', val: sumUntested },
      { col: 10, letter: 'J', val: sumNa }
    ];

    for (const m of totalMappings) {
      setCell(cells, currentRow, m.col, {
        formula: `SUM(${m.letter}${startRow}:${m.letter}${endRow})`,
        cachedValue: m.val,
        dataType: 'number',
        styleKey: 'summaryMetricHeader'
      });
    }

    const totalProgress = sumTotal > 0 ? (sumPass + sumFail + sumNa) / sumTotal : 0;
    setCell(cells, currentRow, 11, {
      formula: `IF(F${currentRow}=0,0,(G${currentRow}+H${currentRow}+J${currentRow})/F${currentRow})`,
      cachedValue: totalProgress,
      dataType: 'number',
      styleKey: 'totalPercent'
    });

    currentRow += 1;
  }

  return {
    sheetName: 'Test Report',
    frozenRows: 7,
    columnWidths,
    rowCount: currentRow - 1,
    columnCount: totalColumns,
    cells,
    merges,
    rowHeights
  };
}

function readSheetRoundStats(sheetModel, sourceRow) {
  const num = (col) => {
    const cell = sheetModel.cells.get(buildCellKey(sourceRow, col));
    if (!cell) return 0;
    const raw = cell.cachedValue !== undefined ? cell.cachedValue : cell.value;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return {
    normal: num(4),
    abnormal: num(5),
    boundary: num(6),
    total: num(7),
    pass: num(8),
    fail: num(10),
    untested: num(12),
    na: num(14)
  };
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

function setCell(cells, rowIndex, columnIndex, cellSpec) {
  cells.set(buildCellKey(rowIndex, columnIndex), cellSpec);
}
