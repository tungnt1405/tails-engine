import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAndNormalizeTestCaseInput } from '../skills/tester-spec/scripts/parsers/testCaseInputValidator.mjs';
import { buildWorkbookModel } from '../skills/tester-spec/scripts/builders/testCaseSheetModelBuilder.mjs';
import { parseCommandLineArguments } from '../skills/tester-spec/scripts/parsers/commandLineArgumentParser.mjs';
import { exportWorkbookToCsvFiles } from '../skills/tester-spec/scripts/exporters/csvTestCaseExporter.mjs';
import { inspectJsonSpec } from '../skills/tester-spec/scripts/inspectJsonSpec.mjs';
import { applySpecUpdates } from '../skills/tester-spec/scripts/updateJsonSpec.mjs';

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

describe('tester-spec CLI default format', () => {
  it('reads defaultExportFormat from config.json when neither -t nor -o extension specifies format', () => {
    const prev = process.env.TESTER_SPEC_DEFAULT_FORMAT;
    delete process.env.TESTER_SPEC_DEFAULT_FORMAT;
    try {
      const configPath = path.join(REPO_ROOT, 'skills', 'tester-spec', 'config.json');
      const expectedFormat = JSON.parse(fs.readFileSync(configPath, 'utf8')).defaultExportFormat;
      const opts = parseCommandLineArguments(['-f', 'cases.json']);
      assert.equal(opts.outputFormat, expectedFormat);
    } finally {
      if (prev !== undefined) process.env.TESTER_SPEC_DEFAULT_FORMAT = prev;
    }
  });

  it('respects TESTER_SPEC_DEFAULT_FORMAT env override and explicit -t priority', () => {
    const prev = process.env.TESTER_SPEC_DEFAULT_FORMAT;
    process.env.TESTER_SPEC_DEFAULT_FORMAT = 'xlsx';
    try {
      const envOpts = parseCommandLineArguments(['-f', 'cases.json']);
      assert.equal(envOpts.outputFormat, 'xlsx');

      const flagOpts = parseCommandLineArguments(['-f', 'cases.json', '-t', 'csv']);
      assert.equal(flagOpts.outputFormat, 'csv');
    } finally {
      if (prev === undefined) delete process.env.TESTER_SPEC_DEFAULT_FORMAT;
      else process.env.TESTER_SPEC_DEFAULT_FORMAT = prev;
    }
  });

  it('infers format from -o extension when -t is omitted', () => {
    const xlsxOpts = parseCommandLineArguments(['-f', 'cases.json', '-o', 'out.xlsx']);
    assert.equal(xlsxOpts.outputFormat, 'xlsx');

    const csvOpts = parseCommandLineArguments(['-f', 'cases.json', '-o', 'out.csv']);
    assert.equal(csvOpts.outputFormat, 'csv');
  });
});

describe('tester-spec inspectJsonSpec & applySpecUpdates', () => {
  it('inspects and updates testcase-spec by reqId and index', () => {
    const spec = {
      projectName: 'Demo',
      sheets: [
        {
          sheetName: 'API_Auth',
          sheetType: 'api',
          apiCases: [
            { reqId: 'AUTH-01', description: 'Missing token', steps: 'Send', expectedResult: '401', type: 'A' },
            { reqId: 'AUTH-02', description: 'Invalid token', steps: 'Send', expectedResult: '401', type: 'A' }
          ]
        }
      ]
    };

    const inspected = inspectJsonSpec(spec, { reqId: 'AUTH-02', full: true });
    assert.equal(inspected.type, 'testcase-spec');
    assert.equal(inspected.valid, true);
    assert.equal(inspected.sheets[0].apiCases.length, 1);
    assert.equal(inspected.sheets[0].apiCases[0].index, 1);

    const updated = applySpecUpdates(spec, [
      { op: 'update', reqId: 'AUTH-01', data: { expectedResult: '401 Unauthorized' } },
      { op: 'add', sheet: 'API_Auth', section: 'apiCases', data: { reqId: 'AUTH-03', description: 'Expired token', steps: 'Send', expectedResult: '401', type: 'A' } },
      { op: 'delete', reqId: 'AUTH-02' }
    ]);

    assert.equal(updated.valid, true);
    assert.equal(updated.data.sheets[0].apiCases.length, 2);
    assert.equal(updated.data.sheets[0].apiCases[0].expectedResult, '401 Unauthorized');
    assert.equal(updated.data.sheets[0].apiCases[1].reqId, 'AUTH-03');
  });

  it('rejects duplicate reqId when adding to testcase-spec', () => {
    const spec = {
      sheets: [
        {
          sheetName: 'API_Auth',
          sheetType: 'api',
          apiCases: [
            { reqId: 'AUTH-01', description: 'Missing token', steps: 'Send', expectedResult: '401', type: 'A' }
          ]
        }
      ]
    };

    assert.throws(
      () => applySpecUpdates(spec, [
        { op: 'add', sheet: 0, section: 'apiCases', data: { reqId: 'AUTH-01', description: 'Dup', steps: 'Send', expectedResult: '401', type: 'A' } }
      ]),
      /Duplicate reqId "AUTH-01"/
    );
  });

  it('inspects and updates postman-spec, postman-collection, and postman-environment', () => {
    const postmanSpec = {
      collectionName: 'Auth API',
      authType: 'bearer',
      environment: {
        name: 'Staging',
        baseUrl: 'https://api.example.com',
        variables: [{ key: 'token', value: 'abc', type: 'secret' }]
      },
      folders: [
        {
          name: '01. Auth',
          requests: [
            { reqId: 'AUTH-01', name: 'Login', method: 'POST', path: '/login', expectedStatus: 200 }
          ]
        }
      ]
    };

    const inspectedSpec = inspectJsonSpec(postmanSpec);
    assert.equal(inspectedSpec.type, 'postman-spec');
    assert.equal(inspectedSpec.variables[0].value, '***');

    const updatedSpec = applySpecUpdates(postmanSpec, [
      { op: 'update', reqId: 'AUTH-01', data: { expectedStatus: 201 } },
      { op: 'add', section: 'variables', data: { key: 'role', value: 'admin', type: 'default' } }
    ]);
    assert.equal(updatedSpec.data.folders[0].requests[0].expectedStatus, 201);
    assert.equal(updatedSpec.data.environment.variables.length, 2);

    const collection = {
      info: { name: 'Auth Collection', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
      item: [
        {
          name: '01. Auth',
          item: [
            { name: '[AUTH-01] Login', request: { method: 'POST', url: '{{base_url}}/login' } }
          ]
        }
      ]
    };
    const inspectedCol = inspectJsonSpec(collection, { reqId: 'AUTH-01' });
    assert.equal(inspectedCol.type, 'postman-collection');
    assert.equal(inspectedCol.folders[0].requests[0].reqId, 'AUTH-01');

    const updatedCol = applySpecUpdates(collection, [
      { op: 'update', reqId: 'AUTH-01', data: { name: '[AUTH-01] Login V2' } }
    ]);
    assert.equal(updatedCol.data.item[0].item[0].name, '[AUTH-01] Login V2');

    const env = {
      name: 'Staging Env',
      _postman_variable_scope: 'environment',
      values: [{ key: 'base_url', value: 'https://old.example.com', type: 'default', enabled: true }]
    };
    const updatedEnv = applySpecUpdates(env, [
      { op: 'update', key: 'base_url', data: { value: 'https://new.example.com' } },
      { op: 'add', data: { key: 'api_key', value: 'xyz', type: 'secret', enabled: true } }
    ]);
    assert.equal(updatedEnv.data.values[0].value, 'https://new.example.com');
    assert.equal(updatedEnv.data.values.length, 2);
  });
});

describe('tester-spec configurable defaultWithReport & CSV report export', () => {
  it('reads defaultWithReport from config.json and respects env and CLI overrides', () => {
    const prev = process.env.TESTER_SPEC_WITH_REPORT;
    delete process.env.TESTER_SPEC_WITH_REPORT;
    try {
      const configPath = path.join(REPO_ROOT, 'skills', 'tester-spec', 'config.json');
      const expectedWithReport = Boolean(JSON.parse(fs.readFileSync(configPath, 'utf8')).defaultWithReport);
      const defaultOpts = parseCommandLineArguments(['-f', 'cases.json']);
      assert.equal(defaultOpts.withReport, expectedWithReport);

      process.env.TESTER_SPEC_WITH_REPORT = 'true';
      const envTrueOpts = parseCommandLineArguments(['-f', 'cases.json']);
      assert.equal(envTrueOpts.withReport, true);

      const cliNoReportOpts = parseCommandLineArguments(['-f', 'cases.json', '--no-report']);
      assert.equal(cliNoReportOpts.withReport, false);

      process.env.TESTER_SPEC_WITH_REPORT = 'false';
      const cliReportOpts = parseCommandLineArguments(['-f', 'cases.json', '-r']);
      assert.equal(cliReportOpts.withReport, true);
    } finally {
      if (prev === undefined) delete process.env.TESTER_SPEC_WITH_REPORT;
      else process.env.TESTER_SPEC_WITH_REPORT = prev;
    }
  });

  it('exports Record of change and Test Report sheets when exporting CSV with withReport=true', () => {
    const payload = {
      projectName: 'Demo',
      sheets: [
        {
          sheetName: 'Login',
          moduleName: 'Login',
          guiCases: [
            { bigItem: 'GUI', testObject: 'Layout', steps: '1. Open', expectedResult: 'OK', testCaseType: 'GUI' }
          ]
        }
      ]
    };
    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    const workbook = buildWorkbookModel(normalized, { withReport: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tester-spec-csv-report-'));
    try {
      const outPath = path.join(tmpDir, 'cases.csv');
      const written = exportWorkbookToCsvFiles(workbook, outPath);
      assert.equal(written.length, 3);
      assert.ok(written.some((p) => p.endsWith('cases_Record of change.csv')));
      assert.ok(written.some((p) => p.endsWith('cases_Test Report.csv')));
      assert.ok(written.some((p) => p.endsWith('cases_Login.csv')));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('formats UI CSV with visual borders, section dividers, and Big item group spacing', () => {
    const payload = {
      sheets: [
        {
          sheetName: 'Login',
          moduleName: 'Login',
          guiCases: [
            { bigItem: 'GUI', testObject: 'Layout', steps: '1. Open', expectedResult: 'OK', testCaseType: 'GUI' }
          ],
          functionCases: [
            { bigItem: 'Flow', testObject: 'Navigate', steps: '1. Go', expectedResult: 'OK', testCaseType: 'Normal case' },
            { bigItem: 'Email', testObject: 'Valid email', steps: '1. Type', expectedResult: 'OK', testCaseType: 'Normal case' },
            { bigItem: 'Email', testObject: 'Invalid email', steps: '1. Type bad', expectedResult: 'Err', testCaseType: 'Abnormal case' }
          ]
        }
      ]
    };
    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    const workbook = buildWorkbookModel(normalized, { withReport: false });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tester-spec-csv-layout-'));
    try {
      const outPath = path.join(tmpDir, 'ui.csv');
      exportWorkbookToCsvFiles(workbook, outPath);
      const lines = fs.readFileSync(outPath, 'utf8').replace(/^\uFEFF/, '').split('\r\n');

      const tcHeaderIdx = lines.findIndex((line) => line.startsWith('TC ID,'));
      assert.ok(tcHeaderIdx > 0, 'TC ID header row exists');
      assert.ok(lines[tcHeaderIdx - 2].startsWith('===,==='), 'Summary/table separator === row precedes table header');
      assert.ok(lines[tcHeaderIdx + 1].startsWith('---,---'), 'Table header is underlined with --- row');

      const guiIdx = lines.findIndex((line) => line.startsWith(',GUI,'));
      const funcIdx = lines.findIndex((line) => line.startsWith(',Function,'));
      assert.ok(guiIdx > tcHeaderIdx + 1, 'GUI divider follows header');
      assert.ok(lines[guiIdx + 1].startsWith('---,---'), 'GUI divider is underlined with ---');
      assert.ok(funcIdx > guiIdx, 'Function divider follows GUI section');
      assert.equal(lines[funcIdx - 1].replace(/,/g, ''), '', 'Blank row precedes Function divider');
      assert.ok(lines[funcIdx + 1].startsWith('---,---'), 'Function divider is underlined with ---');

      const flowIdx = lines.findIndex((line) => line.includes(',Flow,'));
      const email1Idx = lines.findIndex((line) => line.includes(',Valid email,'));
      const email2Idx = lines.findIndex((line) => line.includes(',Invalid email,'));
      assert.equal(email1Idx - flowIdx, 2, 'Blank row separates Flow and Email Big item groups');
      assert.equal(email2Idx - email1Idx, 1, 'Same Big item group rows stay adjacent');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('formats API CSV with --- underline below the 2-row API header', () => {
    const payload = {
      sheets: [
        {
          sheetName: 'API_Auth',
          moduleName: 'POST /login',
          sheetType: 'api',
          apiCases: [
            { reqId: 'AUTH-01', description: 'Valid login', steps: 'Send POST', expectedResult: '200 OK', type: 'N' }
          ]
        }
      ]
    };
    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(payload));
    const workbook = buildWorkbookModel(normalized, { withReport: false });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tester-spec-api-csv-layout-'));
    try {
      const outPath = path.join(tmpDir, 'api.csv');
      exportWorkbookToCsvFiles(workbook, outPath);
      const lines = fs.readFileSync(outPath, 'utf8').replace(/^\uFEFF/, '').split('\r\n');

      const apiTopIdx = lines.findIndex((line) => line.startsWith('#,ReqID,'));
      assert.ok(apiTopIdx > 0, 'API top header row exists');
      assert.ok(lines[apiTopIdx + 1].includes(',Result,'), 'API sub-header immediately follows top header');
      assert.ok(lines[apiTopIdx + 2].startsWith('---,---'), '--- underline follows the 2-row API header');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
