export const TABLE_COLUMN_HEADERS = [
  'TC ID',
  'Screen/Function(*)',
  'Big item',
  'Medium item',
  'Test Object(*)',
  'Pre-condition',
  'Test data',
  'Steps',
  'Expected Result (*)',
  'Test case Type',
  'Priority',
  'Chrome',
  'Firefox',
  'Safari (PC)',
  'Safari (iOS)',
  'Chrome (Android)',
  'Executed Date (*)',
  'Tester (*)',
  'Note'
];

export const TABLE_COLUMN_WIDTHS = [
  10, 22, 22, 20, 32, 24, 24, 38, 42, 16, 12, 12, 12, 14, 14, 16, 18, 14, 30
];

export const API_TABLE_COLUMN_HEADERS = [
  '#',
  'ReqID',
  'Description',
  'Pre-Condition',
  'Step/Procedure',
  'Expected Result/Output',
  'Type',
  'Result',
  'Actual Result/Output',
  'PIC',
  'Confirm Date (MM/DD)',
  'Bug ID',
  'Result',
  'Actual Result/Output',
  'PIC',
  'Confirm Date (MM/DD)',
  'Bug ID'
];

export const API_TABLE_COLUMN_WIDTHS = [
  8, 18, 30, 28, 40, 42, 10, 12, 28, 14, 18, 14, 12, 28, 14, 18, 14
];

export const DEFAULT_BROWSER_ENVIRONMENTS = [
  'Chrome (dev)',
  'Firefox',
  'Safari (PC)'
];

export const SHEET_COLOR_PALETTE = {
  // Unified header color across all sheets (UI, API, Record of change, Test Report)
  HEADER_LIGHT_BLUE_FILL: 'FFDEEAF6',
  TABLE_HEADER_FILL: 'FFDEEAF6',
  REPORT_TITLE_FILL: 'FFDEEAF6',
  GRAY_HEADER_FILL: 'FFDEEAF6',
  TOTAL_PERCENT_FILL: 'FFDEEAF6',
  SECTION_DIVIDER_FILL: 'FFB6D7A8',
  PASSED_HEADER_FILL: 'FFDEEAF6',
  FAILED_HEADER_FILL: 'FFDEEAF6',

  // Execution result colors
  PASSED_CELL_FILL: 'FF51FFA9',
  PENDING_CELL_FILL: 'FFFFA551',
  FAILED_CELL_FILL: 'FFFF000B',
  REJECTED_CELL_FILL: 'FFC8D7DE',
  NA_CELL_FILL: 'FFEFEFEF',

  // Test case type / classification colors
  TYPE_GUI_FILL: 'FF74DCDC',
  TYPE_NORMAL_FILL: 'FF74DCDC',
  TYPE_ABNORMAL_FILL: 'FF74DCDC',
  TYPE_BOUNDARY_FILL: 'FF74DCDC',

  // Priority colors
  PRIORITY_HIGH_FILL: 'FFFF000B',
  PRIORITY_MEDIUM_FILL: 'FFFFA551',
  PRIORITY_LOW_FILL: 'FF51FFA9',

  WHITE_FILL: 'FFFFFFFF',
  BORDER_GRAY: 'FFBFBFBF',
  TEXT_BLACK: 'FF000000'
};

export const SHEET_LAYOUT_ROWS = {
  SUMMARY_START_ROW: 1,
  CLASSIFICATION_TITLE_ROW: 5,
  SUB_HEADER_ROW: 6,
  ROUND_1_ROW: 7,
  ROUND_2_ROW: 8,
  UI_TABLE_HEADER_ROW: 10,
  UI_FROZEN_ROW_COUNT: 10,
  UI_FIRST_DATA_ROW: 11,
  API_ROUND_HEADER_ROW: 10,
  API_SUB_HEADER_ROW: 11,
  API_FROZEN_ROW_COUNT: 11,
  API_FIRST_DATA_ROW: 12
};

export const SUPPORTED_EXPORT_FORMATS = ['csv', 'xlsx', 'xls'];
