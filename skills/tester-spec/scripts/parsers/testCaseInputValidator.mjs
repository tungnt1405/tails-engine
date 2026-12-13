import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_BROWSER_ENVIRONMENTS } from '../constants/testCaseSheetSpecification.mjs';

export function loadAndNormalizeTestCaseInput(inputFilePath, inputJsonString) {
  const rawPayload = readRawJsonPayload(inputFilePath, inputJsonString);
  return normalizeWorkbookPayload(rawPayload);
}

function readRawJsonPayload(inputFilePath, inputJsonString) {
  let jsonText = inputJsonString;

  if (inputFilePath) {
    const resolvedFilePath = path.resolve(inputFilePath);
    if (!fs.existsSync(resolvedFilePath)) {
      throw new Error(`Input JSON file not found: ${resolvedFilePath}`);
    }
    jsonText = fs.readFileSync(resolvedFilePath, 'utf8');
  }

  try {
    return JSON.parse(jsonText);
  } catch (parseError) {
    throw new Error(`Invalid JSON input: ${parseError.message}`);
  }
}

function normalizeWorkbookPayload(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object' || !Array.isArray(rawPayload.sheets) || rawPayload.sheets.length === 0) {
    throw new Error('JSON input must be an object containing a non-empty "sheets" array.');
  }

  const defaultTester = stringOrEmpty(rawPayload.creator) || stringOrEmpty(rawPayload.tester);
  const defaultExecutedDate = stringOrEmpty(rawPayload.createDate) || stringOrEmpty(rawPayload.executedDate) || formatTodayAsYearMonthDay();
  const defaultReviewer = stringOrEmpty(rawPayload.reviewer);
  const defaultReviewDate = stringOrEmpty(rawPayload.reviewDate);
  const defaultTestLevel = stringOrEmpty(rawPayload.testLevel);
  const defaultTestEnvironment = stringOrEmpty(rawPayload.testEnvironment);
  const defaultSheetType = stringOrEmpty(rawPayload.sheetType).toLowerCase();
  const hasExplicitBrowsers = Array.isArray(rawPayload.browsers) && rawPayload.browsers.length > 0;
  const browserEnvironments = hasExplicitBrowsers
    ? rawPayload.browsers.map(stringOrEmpty)
    : DEFAULT_BROWSER_ENVIRONMENTS;

  const normalizedSheets = rawPayload.sheets.map((rawSheet, sheetIndex) =>
    normalizeSingleSheet(rawSheet, sheetIndex, {
      defaultTester,
      defaultExecutedDate,
      defaultReviewer,
      defaultReviewDate,
      defaultTestLevel,
      defaultTestEnvironment,
      defaultSheetType,
      hasExplicitBrowsers,
      browserEnvironments
    })
  );

  return {
    tester: defaultTester,
    executedDate: defaultExecutedDate,
    reviewer: defaultReviewer,
    approver: stringOrEmpty(rawPayload.approver),
    testLevel: defaultTestLevel || (normalizedSheets[0]?.testLevel || ''),
    projectName: stringOrEmpty(rawPayload.projectName),
    projectManager: stringOrEmpty(rawPayload.projectManager),
    changeHistory: Array.isArray(rawPayload.changeHistory) ? rawPayload.changeHistory : [],
    browsers: browserEnvironments,
    sheets: normalizedSheets
  };
}

function normalizeSingleSheet(rawSheet, sheetIndex, defaults) {
  const sheetName = sanitizeExcelSheetName(stringOrEmpty(rawSheet.sheetName) || `Sheet${sheetIndex + 1}`);
  const moduleName = stringOrEmpty(rawSheet.moduleName) || sheetName;
  const screenFunction = stringOrEmpty(rawSheet.screenFunction) || moduleName;

  const apiCases = Array.isArray(rawSheet.apiCases)
    ? rawSheet.apiCases.map(normalizeSingleApiCase)
    : [];

  const guiCases = Array.isArray(rawSheet.guiCases)
    ? rawSheet.guiCases.map((rawCase) => normalizeSingleTestCase(rawCase, screenFunction))
    : [];

  const functionCases = Array.isArray(rawSheet.functionCases)
    ? rawSheet.functionCases.map((rawCase) => normalizeSingleTestCase(rawCase, screenFunction))
    : [];

  const requestedType = stringOrEmpty(rawSheet.sheetType).toLowerCase() || defaults.defaultSheetType;
  const requestedLayout = stringOrEmpty(rawSheet.layoutType).toLowerCase();
  let layoutType;
  if (requestedLayout === 'api' || requestedLayout === 'ui') {
    layoutType = requestedLayout;
  } else if (requestedType === 'api') {
    layoutType = 'api';
  } else if (requestedType === 'ui') {
    layoutType = 'ui';
  } else if (apiCases.length > 0 && guiCases.length === 0 && functionCases.length === 0) {
    layoutType = 'api';
  } else {
    layoutType = 'ui';
  }
  const sheetType = requestedType || layoutType;

  if (layoutType === 'api' && apiCases.length === 0) {
    throw new Error(`API Sheet "${sheetName}" must contain at least one case in "apiCases".`);
  }
  if (layoutType === 'ui' && guiCases.length === 0 && functionCases.length === 0) {
    throw new Error(`Sheet "${sheetName}" must contain at least one case in "guiCases" or "functionCases".`);
  }

  const sheetHasExplicitBrowsers = Array.isArray(rawSheet.browsers) && rawSheet.browsers.length > 0;
  const browsers = sheetHasExplicitBrowsers
    ? rawSheet.browsers.map(stringOrEmpty)
    : defaults.browserEnvironments;

  const creator = stringOrEmpty(rawSheet.creator) || stringOrEmpty(rawSheet.tester) || defaults.defaultTester;
  const createDate = stringOrEmpty(rawSheet.createDate) || stringOrEmpty(rawSheet.executedDate) || defaults.defaultExecutedDate;
  const reviewer = stringOrEmpty(rawSheet.reviewer) || defaults.defaultReviewer;
  const reviewDate = stringOrEmpty(rawSheet.reviewDate) || defaults.defaultReviewDate;
  const testLevel = stringOrEmpty(rawSheet.testLevel) || defaults.defaultTestLevel;
  const testEnvironment =
    stringOrEmpty(rawSheet.testEnvironment) ||
    defaults.defaultTestEnvironment ||
    ((sheetHasExplicitBrowsers || defaults.hasExplicitBrowsers) && layoutType === 'ui'
      ? browsers.join(', ')
      : '');

  return {
    sheetType,
    layoutType,
    sheetName,
    moduleName,
    screenFunction,
    testLevel,
    creator,
    createDate,
    reviewer,
    reviewDate,
    testEnvironment,
    tester: creator,
    executedDate: createDate,
    browsers,
    guiCases,
    functionCases,
    apiCases
  };
}

function normalizeSingleTestCase(rawCase, defaultScreenFunction) {
  return {
    screenFunction: stringOrEmpty(rawCase.screenFunction) || defaultScreenFunction,
    bigItem: stringOrEmpty(rawCase.bigItem),
    mediumItem: stringOrEmpty(rawCase.mediumItem),
    testObject: stringOrEmpty(rawCase.testObject || rawCase.smallItem),
    preCondition: stringOrEmpty(rawCase.preCondition),
    testData: stringOrEmpty(rawCase.testData),
    steps: stringOrEmpty(rawCase.steps),
    expectedResult: stringOrEmpty(rawCase.expectedResult),
    testCaseType: stringOrEmpty(rawCase.testCaseType),
    priority: stringOrEmpty(rawCase.priority),
    chrome: stringOrEmpty(rawCase.chrome),
    firefox: stringOrEmpty(rawCase.firefox),
    safariPc: stringOrEmpty(rawCase.safariPc),
    safariIos: stringOrEmpty(rawCase.safariIos),
    chromeAndroid: stringOrEmpty(rawCase.chromeAndroid),
    executedDate: stringOrEmpty(rawCase.executedDate),
    tester: stringOrEmpty(rawCase.tester),
    note: stringOrEmpty(rawCase.note)
  };
}

function normalizeSingleApiCase(rawCase) {
  const round1 = rawCase.round1 && typeof rawCase.round1 === 'object' ? rawCase.round1 : {};
  const round2 = rawCase.round2 && typeof rawCase.round2 === 'object' ? rawCase.round2 : {};

  return {
    reqId: stringOrEmpty(rawCase.reqId),
    description: stringOrEmpty(rawCase.description),
    preCondition: stringOrEmpty(rawCase.preCondition),
    steps: stringOrEmpty(rawCase.steps || rawCase.stepProcedure),
    expectedResult: stringOrEmpty(rawCase.expectedResult || rawCase.expectedOutput),
    type: normalizeApiCaseType(stringOrEmpty(rawCase.type)),
    round1: {
      result: stringOrEmpty(round1.result || rawCase.result),
      actualResult: stringOrEmpty(round1.actualResult || rawCase.actualResult),
      pic: stringOrEmpty(round1.pic || rawCase.pic),
      confirmDate: stringOrEmpty(round1.confirmDate || rawCase.confirmDate),
      bugId: stringOrEmpty(round1.bugId || rawCase.bugId)
    },
    round2: {
      result: stringOrEmpty(round2.result),
      actualResult: stringOrEmpty(round2.actualResult),
      pic: stringOrEmpty(round2.pic),
      confirmDate: stringOrEmpty(round2.confirmDate),
      bugId: stringOrEmpty(round2.bugId)
    }
  };
}

function normalizeApiCaseType(rawType) {
  const upper = rawType.trim().toUpperCase();
  if (upper === 'N' || upper === 'NORMAL' || upper === 'NORMAL CASE') {
    return 'N';
  }
  if (upper === 'A' || upper === 'ABNORMAL' || upper === 'ABNORMAL CASE') {
    return 'A';
  }
  if (upper === 'B' || upper === 'BOUNDARY' || upper === 'BOUNDARY CASE') {
    return 'B';
  }
  return rawType.trim() || 'N';
}

function sanitizeExcelSheetName(name) {
  const cleaned = name.replace(/[\\/*?:[\]]/g, '_').trim();
  return (cleaned || 'TestCases').slice(0, 31);
}

function formatTodayAsYearMonthDay() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

function stringOrEmpty(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim();
}
