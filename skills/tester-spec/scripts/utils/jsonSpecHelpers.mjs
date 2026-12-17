import fs from 'node:fs';
import path from 'node:path';
import { loadAndNormalizeTestCaseInput } from '../parsers/testCaseInputValidator.mjs';
import { validatePostmanSpec } from '../parsers/postmanInputValidator.mjs';

export const SPEC_TYPES = [
  'testcase-spec',
  'postman-spec',
  'postman-collection',
  'postman-environment'
];

export function readJsonFromFile(filePath) {
  const resolvedPath = path.resolve(filePath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`File not found: ${resolvedPath}`);
  }
  const rawText = fs.readFileSync(resolvedPath, 'utf8').replace(/^\uFEFF/, '');
  try {
    return {
      resolvedPath,
      data: JSON.parse(rawText)
    };
  } catch (error) {
    throw new Error(`Invalid JSON in "${resolvedPath}": ${error.message}`);
  }
}

export function detectJsonSpecType(data, explicitType = '') {
  if (explicitType) {
    const normalized = explicitType.trim().toLowerCase();
    if (!SPEC_TYPES.includes(normalized)) {
      throw new Error(`Unsupported --type "${explicitType}". Supported: ${SPEC_TYPES.join(', ')}.`);
    }
    return normalized;
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON root must be an object.');
  }

  if (Array.isArray(data.sheets)) {
    return 'testcase-spec';
  }
  if (Array.isArray(data.folders)) {
    return 'postman-spec';
  }
  if (data.info && Array.isArray(data.item)) {
    return 'postman-collection';
  }
  if (Array.isArray(data.values) && (data._postman_variable_scope === 'environment' || 'name' in data)) {
    return 'postman-environment';
  }

  throw new Error(
    'Unable to auto-detect JSON type. Expected one of: testcase-spec (sheets[]), postman-spec (folders[]), postman-collection (info + item[]), postman-environment (values[]).'
  );
}

export function validateSpecData(data, specType) {
  const warnings = [];
  if (specType === 'testcase-spec') {
    const normalized = loadAndNormalizeTestCaseInput(null, JSON.stringify(data));
    const seenReqIds = new Set();
    for (const sheet of normalized.sheets) {
      for (const apiCase of sheet.apiCases || []) {
        const reqId = String(apiCase.reqId || '').trim();
        if (!reqId) {
          warnings.push(`Sheet "${sheet.sheetName}" has an API case with empty reqId.`);
          continue;
        }
        if (seenReqIds.has(reqId)) {
          throw new Error(`Duplicate reqId "${reqId}" found in testcase-spec.`);
        }
        seenReqIds.add(reqId);
      }
    }
    return { valid: true, warnings };
  }

  if (specType === 'postman-spec') {
    validatePostmanSpec(data);
    const seenReqIds = new Set();
    for (const folder of data.folders) {
      for (const req of folder.requests) {
        const reqId = String(req.reqId || '').trim();
        if (reqId) {
          if (seenReqIds.has(reqId)) {
            throw new Error(`Duplicate reqId "${reqId}" found in postman-spec.`);
          }
          seenReqIds.add(reqId);
        }
      }
    }
    return { valid: true, warnings };
  }

  if (specType === 'postman-collection') {
    if (!data.info || typeof data.info !== 'object' || !String(data.info.name || '').trim()) {
      throw new Error('Postman collection must have "info.name".');
    }
    if (!Array.isArray(data.item)) {
      throw new Error('Postman collection must have an "item" array.');
    }
    validateCollectionItems(data.item, 'item');
    return { valid: true, warnings };
  }

  if (specType === 'postman-environment') {
    if (!String(data.name || '').trim()) {
      throw new Error('Postman environment must have a non-empty "name".');
    }
    if (!Array.isArray(data.values)) {
      throw new Error('Postman environment must have a "values" array.');
    }
    const seenKeys = new Set();
    data.values.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') {
        throw new Error(`values[${idx}] must be an object.`);
      }
      const key = String(entry.key || '').trim();
      if (!key) {
        throw new Error(`values[${idx}] is missing a non-empty "key".`);
      }
      if (seenKeys.has(key)) {
        warnings.push(`Duplicate environment variable key "${key}" at values[${idx}].`);
      }
      seenKeys.add(key);
    });
    return { valid: true, warnings };
  }

  throw new Error(`Unsupported spec type: ${specType}`);
}

function validateCollectionItems(items, pathPrefix) {
  items.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`${pathPrefix}[${idx}] must be an object.`);
    }
    if (!String(entry.name || '').trim()) {
      throw new Error(`${pathPrefix}[${idx}] is missing a non-empty "name".`);
    }
    if (Array.isArray(entry.item)) {
      validateCollectionItems(entry.item, `${pathPrefix}[${idx}].item`);
    } else if (!entry.request || typeof entry.request !== 'object') {
      throw new Error(`${pathPrefix}[${idx}] ("${entry.name}") must have either "item" (folder) or "request".`);
    }
  });
}

export function extractCollectionReqId(itemName) {
  const match = String(itemName || '').match(/^\[([^\]]+)\]/);
  return match && match[1] ? match[1].trim() : '';
}

export function resolveSelectorIndex(items, selector, label = 'item') {
  if (selector === undefined || selector === null || selector === '') {
    throw new Error(`Missing ${label} selector.`);
  }
  if (typeof selector === 'number' || /^\d+$/.test(String(selector).trim())) {
    const idx = Number(selector);
    if (!Number.isInteger(idx) || idx < 0 || idx >= items.length) {
      throw new Error(`${label} index ${idx} out of range (0..${Math.max(0, items.length - 1)}).`);
    }
    return idx;
  }
  const target = String(selector).trim().toLowerCase();
  const foundIdx = items.findIndex((item) => {
    const candidates = [item?.sheetName, item?.name, item?.reqId, item?.key]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase());
    return candidates.includes(target);
  });
  if (foundIdx === -1) {
    throw new Error(`${label} "${selector}" not found.`);
  }
  return foundIdx;
}
