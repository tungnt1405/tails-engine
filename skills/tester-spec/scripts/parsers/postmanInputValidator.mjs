import fs from 'node:fs';
import path from 'node:path';

const SUPPORTED_AUTH_TYPES = ['none', 'bearer', 'session_csrf', 'api_key'];

/**
 * Loads, parses, and validates a Postman collection/environment specification JSON.
 */
export function loadAndValidatePostmanInput(inputFilePath, inputJsonString) {
  const rawSpec = readRawPostmanJson(inputFilePath, inputJsonString);
  return validatePostmanSpec(rawSpec);
}

function readRawPostmanJson(inputFilePath, inputJsonString) {
  let jsonText = inputJsonString;

  if (inputFilePath) {
    const resolvedPath = path.resolve(inputFilePath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Input JSON file not found: ${resolvedPath}`);
    }
    jsonText = fs.readFileSync(resolvedPath, 'utf8');
  }

  try {
    return JSON.parse(jsonText);
  } catch (error) {
    throw new Error(`Invalid Postman JSON input: ${error.message}`);
  }
}

export function validatePostmanSpec(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new Error('Postman spec must be a JSON object.');
  }

  const authType = String(spec.authType || 'none').trim().toLowerCase();
  if (!SUPPORTED_AUTH_TYPES.includes(authType)) {
    throw new Error(
      `Unsupported authType "${spec.authType}". Supported: ${SUPPORTED_AUTH_TYPES.join(', ')}.`
    );
  }

  if (!Array.isArray(spec.folders) || spec.folders.length === 0) {
    throw new Error('Postman spec must contain a non-empty "folders" array.');
  }

  spec.folders.forEach((folder, folderIndex) => {
    if (!folder || typeof folder !== 'object') {
      throw new Error(`folders[${folderIndex}] must be an object.`);
    }
    if (!String(folder.name || '').trim()) {
      throw new Error(`folders[${folderIndex}] is missing a non-empty "name".`);
    }
    if (!Array.isArray(folder.requests) || folder.requests.length === 0) {
      throw new Error(`folders[${folderIndex}] ("${folder.name}") must contain a non-empty "requests" array.`);
    }

    folder.requests.forEach((requestSpec, reqIndex) => {
      if (!requestSpec || typeof requestSpec !== 'object') {
        throw new Error(`folders[${folderIndex}].requests[${reqIndex}] must be an object.`);
      }
      const hasIdentifier = String(requestSpec.reqId || '').trim() || String(requestSpec.name || '').trim();
      if (!hasIdentifier) {
        throw new Error(
          `folders[${folderIndex}].requests[${reqIndex}] must have a "reqId" or "name".`
        );
      }
      const hasTarget = String(requestSpec.path || '').trim() || String(requestSpec.url || '').trim();
      if (!hasTarget) {
        throw new Error(
          `folders[${folderIndex}].requests[${reqIndex}] ("${hasIdentifier}") is missing "path" or "url".`
        );
      }
    });
  });

  return spec;
}
