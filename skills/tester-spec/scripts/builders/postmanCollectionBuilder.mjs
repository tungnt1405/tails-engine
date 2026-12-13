import crypto from 'node:crypto';

export function buildPostmanCollection(spec) {
  const collectionName = stringOrFallback(spec.collectionName, 'API Test Collection');
  const description = stringOrFallback(spec.description, '');
  const authType = stringOrFallback(spec.authType, 'none').toLowerCase();

  const collection = {
    info: {
      _postman_id: crypto.randomUUID(),
      name: collectionName,
      description,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    item: (spec.folders || []).map((folder) => buildFolderItem(folder, authType))
  };

  const collectionEvents = buildCollectionLevelEvents(authType, spec.collectionEvents);
  if (collectionEvents.length > 0) {
    collection.event = collectionEvents;
  }

  return collection;
}

export function buildPostmanEnvironment(spec) {
  const envSpec = spec.environment && typeof spec.environment === 'object' ? spec.environment : {};
  const envName = stringOrFallback(envSpec.name, `${stringOrFallback(spec.collectionName, 'API')} - Environment`);
  const baseUrl = stringOrFallback(envSpec.baseUrl, 'http://localhost:8000');

  const values = [
    {
      key: 'base_url',
      value: baseUrl,
      type: 'default',
      enabled: true
    }
  ];

  const authType = stringOrFallback(spec.authType, 'none').toLowerCase();
  const existingKeys = new Set(['base_url']);

  if (authType === 'bearer' && !hasVar(envSpec.variables, 'access_token')) {
    values.push({ key: 'access_token', value: '', type: 'secret', enabled: true });
    existingKeys.add('access_token');
  }
  if (authType === 'session_csrf') {
    for (const key of ['csrf_token', 'csrf_token_timestamp', 'xsrf_token']) {
      if (!hasVar(envSpec.variables, key)) {
        values.push({ key, value: '', type: 'default', enabled: true });
        existingKeys.add(key);
      }
    }
  }
  if (authType === 'api_key' && !hasVar(envSpec.variables, 'api_key')) {
    values.push({ key: 'api_key', value: '', type: 'secret', enabled: true });
    existingKeys.add('api_key');
  }

  for (const v of envSpec.variables || []) {
    if (!v || !v.key || existingKeys.has(v.key)) continue;
    existingKeys.add(v.key);
    values.push({
      key: String(v.key),
      value: v.value !== undefined && v.value !== null ? String(v.value) : '',
      type: v.type === 'secret' ? 'secret' : 'default',
      enabled: v.enabled !== false
    });
  }

  return {
    id: crypto.randomUUID(),
    name: envName,
    values,
    _postman_variable_scope: 'environment',
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: 'generating-test-cases/1.0.0'
  };
}

function hasVar(variables, key) {
  return Array.isArray(variables) && variables.some((v) => v && v.key === key);
}

function buildFolderItem(folder, authType) {
  const item = {
    name: stringOrFallback(folder.name, 'API Folder'),
    description: stringOrFallback(folder.description, ''),
    item: []
  };

  if (Array.isArray(folder.folders)) {
    for (const subFolder of folder.folders) {
      item.item.push(buildFolderItem(subFolder, authType));
    }
  }

  if (Array.isArray(folder.requests)) {
    for (const reqSpec of folder.requests) {
      item.item.push(buildRequestItem(reqSpec, authType));
    }
  }

  return item;
}

function buildRequestItem(reqSpec, authType) {
  const reqIdPrefix = reqSpec.reqId ? `[${reqSpec.reqId}] ` : '';
  const name = `${reqIdPrefix}${stringOrFallback(reqSpec.name, 'Unnamed Request')}`;
  const method = stringOrFallback(reqSpec.method, 'GET').toUpperCase();
  const urlObj = buildUrlObject(reqSpec.url || reqSpec.path || '/', reqSpec.query);
  const headers = buildHeaders(reqSpec, authType);

  const request = {
    method,
    header: headers,
    url: urlObj
  };

  if (reqSpec.description) {
    request.description = String(reqSpec.description);
  }

  const body = buildRequestBody(reqSpec);
  if (body) {
    request.body = body;
  }

  const item = {
    name,
    request,
    response: []
  };

  const events = buildRequestEvents(reqSpec);
  if (events.length > 0) {
    item.event = events;
  }

  return item;
}

function buildUrlObject(rawPathOrUrl, queryList) {
  const cleanUrl = String(rawPathOrUrl).trim();
  const isFullWithBase = cleanUrl.startsWith('{{base_url}}') || /^https?:\/\//i.test(cleanUrl);
  const baseWithPath = isFullWithBase
    ? cleanUrl
    : `{{base_url}}${cleanUrl.startsWith('/') ? '' : '/'}${cleanUrl}`;

  const [pathPart, inlineQuery] = baseWithPath.split('?');
  const pathSegments = pathPart
    .replace(/^\{\{base_url\}\}\/?/, '')
    .replace(/^https?:\/\/[^/]+\/?/, '')
    .split('/')
    .filter(Boolean);

  const query = [];
  if (inlineQuery) {
    for (const pair of inlineQuery.split('&')) {
      if (!pair) continue;
      const [k, v = ''] = pair.split('=');
      query.push({ key: decodeURIComponent(k), value: decodeURIComponent(v) });
    }
  }
  if (Array.isArray(queryList)) {
    for (const q of queryList) {
      if (!q || !q.key) continue;
      const entry = { key: String(q.key), value: q.value !== undefined ? String(q.value) : '' };
      if (q.disabled) entry.disabled = true;
      query.push(entry);
    }
  }

  const enabledQuery = query.filter((q) => !q.disabled);
  const queryString = enabledQuery.length > 0
    ? `?${enabledQuery.map((q) => `${q.key}=${q.value}`).join('&')}`
    : '';

  const urlObj = {
    raw: `${pathPart}${queryString}`,
    host: ['{{base_url}}'],
    path: pathSegments
  };

  if (query.length > 0) {
    urlObj.query = query;
  }

  return urlObj;
}

function buildHeaders(reqSpec, authType) {
  const headers = [];
  const headerMap = new Map();

  const addHeader = (key, value) => {
    const lower = key.toLowerCase();
    if (!headerMap.has(lower)) {
      headerMap.set(lower, { key, value });
      headers.push(headerMap.get(lower));
    } else {
      headerMap.get(lower).value = value;
    }
  };

  addHeader('Accept', 'application/json');

  if (reqSpec.bodyMode === 'raw_json' || (!reqSpec.bodyMode && reqSpec.body && typeof reqSpec.body === 'object' && !Array.isArray(reqSpec.body))) {
    addHeader('Content-Type', 'application/json');
  } else if (reqSpec.bodyMode === 'urlencoded') {
    addHeader('Content-Type', 'application/x-www-form-urlencoded');
  }

  if (!reqSpec.skipAuth) {
    if (authType === 'bearer') {
      addHeader('Authorization', 'Bearer {{access_token}}');
    } else if (authType === 'api_key') {
      addHeader('X-API-Key', '{{api_key}}');
    }
  }

  if (Array.isArray(reqSpec.headers)) {
    for (const h of reqSpec.headers) {
      if (h && h.key) {
        addHeader(String(h.key), h.value !== undefined ? String(h.value) : '');
      }
    }
  }

  return headers;
}

function buildRequestBody(reqSpec) {
  if (reqSpec.body === undefined || reqSpec.body === null || reqSpec.bodyMode === 'none') {
    return null;
  }

  const mode = reqSpec.bodyMode || (typeof reqSpec.body === 'string' ? 'raw_json' : 'raw_json');

  if (mode === 'urlencoded') {
    const entries = Array.isArray(reqSpec.body)
      ? reqSpec.body
      : Object.entries(reqSpec.body).map(([key, value]) => ({ key, value: String(value ?? '') }));
    return {
      mode: 'urlencoded',
      urlencoded: entries.map((e) => ({
        key: String(e.key),
        value: String(e.value ?? ''),
        type: 'text'
      }))
    };
  }

  if (mode === 'formdata') {
    const entries = Array.isArray(reqSpec.body)
      ? reqSpec.body
      : Object.entries(reqSpec.body).map(([key, value]) => ({ key, value: String(value ?? ''), type: 'text' }));
    return {
      mode: 'formdata',
      formdata: entries.map((e) => ({
        key: String(e.key),
        value: String(e.value ?? ''),
        type: e.type === 'file' ? 'file' : 'text'
      }))
    };
  }

  const rawText = typeof reqSpec.body === 'string'
    ? reqSpec.body
    : JSON.stringify(reqSpec.body, null, 2);

  return {
    mode: 'raw',
    raw: rawText,
    options: {
      raw: {
        language: 'json'
      }
    }
  };
}

function buildRequestEvents(reqSpec) {
  const events = [];

  if (Array.isArray(reqSpec.preRequestScript) && reqSpec.preRequestScript.length > 0) {
    events.push({
      listen: 'prerequest',
      script: {
        type: 'text/javascript',
        exec: reqSpec.preRequestScript
      }
    });
  }

  const testLines = [];
  const label = reqSpec.reqId ? `${reqSpec.reqId}: ` : '';

  if (reqSpec.expectedStatus !== undefined) {
    if (Array.isArray(reqSpec.expectedStatus)) {
      testLines.push(`pm.test('${escapeJs(label)}Status code is in [${reqSpec.expectedStatus.join(', ')}]', () => {`);
      testLines.push(`    pm.expect(pm.response.code).to.be.oneOf([${reqSpec.expectedStatus.join(', ')}]);`);
      testLines.push('});');
    } else {
      testLines.push(`pm.test('${escapeJs(label)}Status ${reqSpec.expectedStatus}', () => pm.response.to.have.status(${reqSpec.expectedStatus}));`);
    }
  }

  const assertions = reqSpec.assertions && typeof reqSpec.assertions === 'object' ? reqSpec.assertions : {};

  if (assertions.isJsonArray) {
    testLines.push(`pm.test('${escapeJs(label)}Response is JSON array', () => pm.expect(pm.response.json()).to.be.an('array'));`);
  }

  if (Array.isArray(assertions.hasProperties)) {
    for (const prop of assertions.hasProperties) {
      testLines.push(`pm.test('${escapeJs(label)}Response has property ${escapeJs(prop)}', () => {`);
      testLines.push('    const jsonData = pm.response.json();');
      testLines.push(`    pm.expect(jsonData).to.have.nested.property('${escapeJs(prop)}');`);
      testLines.push('});');
    }
  }

  if (assertions.jsonEquals && typeof assertions.jsonEquals === 'object') {
    for (const [propPath, expectedVal] of Object.entries(assertions.jsonEquals)) {
      testLines.push(`pm.test('${escapeJs(label)}${escapeJs(propPath)} equals expected', () => {`);
      testLines.push('    const jsonData = pm.response.json();');
      testLines.push(`    pm.expect(jsonData).to.have.nested.property('${escapeJs(propPath)}', ${JSON.stringify(expectedVal)});`);
      testLines.push('});');
    }
  }

  if (Array.isArray(assertions.notContains)) {
    testLines.push('const responseText = pm.response.text();');
    for (const forbidden of assertions.notContains) {
      testLines.push(`pm.test('${escapeJs(label)}Response does not contain ${escapeJs(forbidden)}', () => {`);
      testLines.push(`    pm.expect(responseText).to.not.include(${JSON.stringify(forbidden)});`);
      testLines.push('});');
    }
  }

  if (Array.isArray(assertions.saveEnvVars) && assertions.saveEnvVars.length > 0) {
    testLines.push('try {');
    testLines.push('    const resJson = pm.response.json();');
    for (const item of assertions.saveEnvVars) {
      if (!item || !item.envKey || !item.jsonPath) continue;
      testLines.push(`    const val_${item.envKey} = ${buildNestedAccessor('resJson', item.jsonPath)};`);
      testLines.push(`    if (val_${item.envKey} !== undefined && val_${item.envKey} !== null) {`);
      testLines.push(`        pm.environment.set('${escapeJs(item.envKey)}', String(val_${item.envKey}));`);
      testLines.push('    }');
    }
    testLines.push('} catch (e) {}');
  }

  if (Array.isArray(reqSpec.testScript) && reqSpec.testScript.length > 0) {
    testLines.push(...reqSpec.testScript);
  }

  if (testLines.length > 0) {
    events.push({
      listen: 'test',
      script: {
        type: 'text/javascript',
        exec: testLines
      }
    });
  }

  return events;
}

function buildCollectionLevelEvents(authType, customEvents) {
  if (Array.isArray(customEvents) && customEvents.length > 0) {
    return customEvents;
  }

  if (authType === 'session_csrf') {
    return [
      {
        listen: 'prerequest',
        script: {
          type: 'text/javascript',
          exec: [
            '// Auto-inject X-XSRF-TOKEN from cookie if available',
            "const xsrfToken = pm.cookies.get('XSRF-TOKEN');",
            'if (xsrfToken) {',
            '    const decoded = decodeURIComponent(xsrfToken);',
            "    pm.request.headers.upsert({ key: 'X-XSRF-TOKEN', value: decoded });",
            "    pm.environment.set('xsrf_token', decoded);",
            '}',
            "pm.request.headers.upsert({ key: 'X-Requested-With', value: 'XMLHttpRequest' });"
          ]
        }
      },
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: [
            'if (pm.response.code === 419) {',
            "    console.warn('419 Page Expired - CSRF token expired. Refresh CSRF token and retry.');",
            "    pm.environment.unset('csrf_token');",
            '}'
          ]
        }
      }
    ];
  }

  return [];
}

function buildNestedAccessor(rootVar, dotPath) {
  return dotPath
    .split('.')
    .filter(Boolean)
    .reduce((acc, part) => `${acc}?.[${JSON.stringify(part)}]`, rootVar);
}

function escapeJs(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function stringOrFallback(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === '') {
    return fallback;
  }
  return String(val).trim();
}
