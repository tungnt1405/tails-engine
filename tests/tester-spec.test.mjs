import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAndNormalizeTestCaseInput } from '../skills/tester-spec/scripts/parsers/testCaseInputValidator.mjs';
import { buildWorkbookModel } from '../skills/tester-spec/scripts/builders/testCaseSheetModelBuilder.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('tester-spec JSON-driven testLevel and sheetType', () => {
  it('does not hardcode testLevel or testEnvironment when omitted in JSON', () => {
    const payload = {
      sheets: [
        {
          sheetName: 'API_Load',
          moduleName: 'GET /api/items',
          sheetType: 'api',
          apiCases: [
            {
              reqId: 'PERF-01',
              description: 'Check response time',
              steps: 'Send GET',
              expectedResult: '200 OK < 200ms',
              type: 'N',
            },
          ],
        },
      ],
    };

    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    assert.equal(normalized.testLevel, '');
    assert.equal(normalized.sheets[0].testLevel, '');
    assert.equal(normalized.sheets[0].testEnvironment, '');
  });

  it('uses root or per-sheet testLevel and testEnvironment from JSON', () => {
    const payload = {
      testLevel: 'Performance Test',
      testEnvironment: 'k6 v0.50 (Staging)',
      sheets: [
        {
          sheetName: 'Load_Test',
          moduleName: 'POST /api/orders',
          sheetType: 'performance',
          apiCases: [
            {
              reqId: 'PERF-01',
              description: '100 VUs',
              steps: 'Run k6',
              expectedResult: 'p95 < 300ms',
              type: 'N',
            },
          ],
        },
        {
          sheetName: 'Security_UI',
          moduleName: 'Login',
          sheetType: 'security',
          testLevel: 'Security Test',
          testEnvironment: 'OWASP ZAP + Chrome',
          functionCases: [
            {
              bigItem: 'XSS',
              testObject: 'Script injection',
              steps: '1. Input <script>',
              expectedResult: 'Escaped',
              testCaseType: 'Abnormal case',
            },
          ],
        },
      ],
    };

    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    assert.equal(normalized.testLevel, 'Performance Test');
    assert.equal(normalized.sheets[0].sheetType, 'performance');
    assert.equal(normalized.sheets[0].layoutType, 'api');
    assert.equal(normalized.sheets[0].testLevel, 'Performance Test');
    assert.equal(normalized.sheets[0].testEnvironment, 'k6 v0.50 (Staging)');

    assert.equal(normalized.sheets[1].sheetType, 'security');
    assert.equal(normalized.sheets[1].layoutType, 'ui');
    assert.equal(normalized.sheets[1].testLevel, 'Security Test');
    assert.equal(normalized.sheets[1].testEnvironment, 'OWASP ZAP + Chrome');

    const workbook = buildWorkbookModel(normalized, { withReport: true });
    assert.equal(workbook.sheets.length, 4);
    assert.equal(workbook.sheets[1].cells.get('1:1').value, 'Performance Test Report');
  });

  it('uses generic "Test Report" title when testLevel is omitted in JSON', () => {
    const payload = {
      sheets: [
        {
          sheetName: 'Smoke',
          moduleName: 'Home',
          guiCases: [
            {
              bigItem: 'GUI',
              testObject: 'Render',
              steps: '1. Open',
              expectedResult: 'Visible',
              testCaseType: 'GUI',
            },
          ],
        },
      ],
    };

    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    const workbook = buildWorkbookModel(normalized, { withReport: true });
    assert.equal(workbook.sheets[1].cells.get('1:1').value, 'Test Report');
  });

  it('keeps backward compatibility with sample templates', () => {
    const apiSample = path.join(
      REPO_ROOT,
      'skills',
      'tester-spec',
      'templates',
      'sample-api-testcase-input.json'
    );
    const uiSample = path.join(
      REPO_ROOT,
      'skills',
      'tester-spec',
      'templates',
      'sample-testcase-input.json'
    );

    const apiNorm = loadAndNormalizeTestCaseInput(apiSample, null);
    assert.equal(apiNorm.testLevel, 'Integration Test');
    assert.equal(apiNorm.sheets[0].sheetType, 'api');
    assert.equal(apiNorm.sheets[0].layoutType, 'api');

    const uiNorm = loadAndNormalizeTestCaseInput(uiSample, null);
    assert.equal(uiNorm.testLevel, 'System Test');
    assert.equal(uiNorm.sheets[0].sheetType, 'ui');
    assert.equal(uiNorm.sheets[0].layoutType, 'ui');
  });
});
