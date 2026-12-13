import fs from 'node:fs';
import path from 'node:path';

export const SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Strip matching surrounding single or double quotes only when the entire value
 * is a single quoted literal.
 */
function unquote(value) {
  if (value.length < 2) {
    return value;
  }

  if (value.startsWith('"') && value.endsWith('"')) {
    const inner = value.slice(1, -1);
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === '\\') {
        i += 1;
        continue;
      }
      if (inner[i] === '"') {
        return value;
      }
    }
    return inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }

  if (value.startsWith("'") && value.endsWith("'")) {
    const inner = value.slice(1, -1);
    if (inner.includes("'")) {
      return value;
    }
    return inner;
  }

  return value;
}

/**
 * Parse YAML-like frontmatter from a SKILL.md string.
 * Normalizes CRLF, requires opening/closing `---` delimiters, supports multi-line
 * block scalars (`|` / `>`), and isolates nested blocks so they never clobber
 * top-level keys.
 */
export function parseFrontmatter(markdownContent) {
  if (typeof markdownContent !== 'string') {
    throw new TypeError('markdownContent must be a string');
  }

  const normalized = markdownContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const lineCount = normalized.endsWith('\n') ? lines.length - 1 : lines.length;

  if (lines[0] !== '---') {
    throw new Error('SKILL.md must start with an opening "---" frontmatter delimiter on line 1');
  }

  const closingIndex = lines.indexOf('---', 1);
  if (closingIndex === -1) {
    throw new Error('SKILL.md frontmatter is missing a closing "---" delimiter');
  }

  const frontmatter = {};
  let currentKey = null;
  let inBlockScalar = false;

  for (let i = 1; i < closingIndex; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      if (inBlockScalar && currentKey) {
        frontmatter[currentKey] = frontmatter[currentKey]
          ? `${frontmatter[currentKey]}\n`
          : '';
      }
      continue;
    }

    if (trimmed.startsWith('#')) {
      continue;
    }

    const isIndented = rawLine !== rawLine.trimStart();
    if (isIndented) {
      if (inBlockScalar && currentKey) {
        frontmatter[currentKey] = frontmatter[currentKey]
          ? `${frontmatter[currentKey]}\n${trimmed}`
          : trimmed;
      }
      // Nested mapping/list lines (e.g. under `metadata:`) are ignored so they
      // cannot overwrite top-level frontmatter keys.
      continue;
    }

    const colonIndex = rawLine.indexOf(':');
    if (colonIndex === -1) {
      throw new Error(`Malformed frontmatter line ${i + 1}: expected "key: value"`);
    }

    const key = rawLine.slice(0, colonIndex).trim();
    const rawValue = rawLine.slice(colonIndex + 1).trim();
    if (!key) {
      throw new Error(`Malformed frontmatter line ${i + 1}: empty key`);
    }

    currentKey = key;
    if (rawValue === '|' || rawValue === '>' || rawValue === '|-' || rawValue === '>-') {
      inBlockScalar = true;
      frontmatter[key] = '';
    } else {
      inBlockScalar = false;
      frontmatter[key] = unquote(rawValue);
    }
  }

  const body = lines.slice(closingIndex + 1).join('\n');
  return { frontmatter, body, lineCount };
}

/**
 * Resolve targetPath inside baseDir, throwing if path traversal or symlinks escape baseDir.
 */
export function resolveInside(baseDir, targetPath, { allowEqual = false } = {}) {
  if (typeof targetPath !== 'string' || targetPath.trim() === '') {
    throw new Error('targetPath must be a non-empty string');
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, targetPath);

  const isEqual = resolvedTarget === resolvedBase;
  const isInside = resolvedTarget.startsWith(resolvedBase + path.sep);

  if (!isInside && !(allowEqual && isEqual)) {
    throw new Error(`Path "${targetPath}" escapes base directory "${resolvedBase}"`);
  }

  if (fs.existsSync(resolvedBase) && fs.existsSync(resolvedTarget)) {
    const realBase = fs.realpathSync(resolvedBase);
    const realTarget = fs.realpathSync(resolvedTarget);
    const realEqual = realTarget === realBase;
    const realInside = realTarget.startsWith(realBase + path.sep);
    if (!realInside && !(allowEqual && realEqual)) {
      throw new Error(`Symlink "${targetPath}" escapes base directory "${realBase}"`);
    }
  }

  return resolvedTarget;
}

/**
 * Discover all skill directories under `<repoRoot>/skills`, sorted by directory name.
 * If `onError` is provided, per-skill read/parse errors are passed to `onError(dirName, err)`
 * instead of aborting discovery.
 */
export function discoverSkills(repoRoot, { onError } = {}) {
  const skillsDir = path.join(repoRoot, 'skills');
  if (!fs.existsSync(skillsDir)) {
    return [];
  }

  const entries = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const skills = [];
  for (const entry of entries) {
    const dirName = entry.name;
    const dirPath = path.join(skillsDir, dirName);
    const skillFilePath = path.join(dirPath, 'SKILL.md');

    try {
      if (!fs.existsSync(skillFilePath)) {
        throw new Error(`Missing SKILL.md in skill directory: ${dirPath}`);
      }

      const content = fs.readFileSync(skillFilePath, 'utf8');
      const { frontmatter, body, lineCount } = parseFrontmatter(content);

      skills.push({
        dirName,
        dirPath,
        skillFilePath,
        frontmatter,
        body,
        lineCount,
      });
    } catch (err) {
      if (typeof onError === 'function') {
        onError(dirName, err);
      } else {
        throw err;
      }
    }
  }

  return skills;
}
