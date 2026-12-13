import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { SKILL_NAME_RE, discoverSkills, resolveInside } from './lib/skills.mjs';

const DISALLOWED_AI_GRADING_FIELDS = [
  'rubric',
  'llmJudge',
  'llm_judge',
  'aiGrade',
  'ai_grade',
  'selfGrade',
  'self_grade',
  'judgePrompt',
  'judge_prompt',
  'graderPrompt',
  'grader_prompt',
  'modelGrader',
  'model_grader',
];

const VALID_CHECK_TYPES = new Set([
  'fileExists',
  'fileNonEmpty',
  'fileContains',
  'fileMatches',
]);

const TRIGGER_CUE_RE = /\b(when|use\s+when|use\s+for|if\s+asked|trigger)\b/i;

function validateDeterministicChecks(checks, label, errors) {
  for (let j = 0; j < checks.length; j += 1) {
    const check = checks[j];
    const checkLabel = `${label}.checks[${j}]`;

    if (!check || typeof check !== 'object' || Array.isArray(check)) {
      errors.push(`${checkLabel} must be an object`);
      continue;
    }

    for (const forbidden of DISALLOWED_AI_GRADING_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(check, forbidden)) {
        errors.push(`${checkLabel} specifies disallowed AI/LLM self-grading field "${forbidden}"`);
      }
    }

    if (!VALID_CHECK_TYPES.has(check.type)) {
      errors.push(
        `${checkLabel} has invalid "type" ("${check.type}"); expected one of ${[...VALID_CHECK_TYPES].join(', ')}`
      );
    }

    if (typeof check.path !== 'string' || check.path.trim() === '') {
      errors.push(`${checkLabel} must have a non-empty string "path"`);
    } else if (path.isAbsolute(check.path)) {
      errors.push(`${checkLabel} "path" must be relative to the workspace`);
    } else {
      try {
        resolveInside('/workspace', check.path);
      } catch (err) {
        errors.push(`${checkLabel} invalid "path": ${err.message}`);
      }
    }

    if (check.type === 'fileContains' || check.type === 'fileMatches') {
      if (typeof check.pattern !== 'string' || check.pattern.length === 0) {
        errors.push(`${checkLabel} (${check.type}) requires a non-empty string "pattern"`);
      } else if (check.type === 'fileMatches') {
        try {
          new RegExp(check.pattern, check.flags || '');
        } catch (err) {
          errors.push(`${checkLabel} invalid regex pattern: ${err.message}`);
        }
      }
    }
  }
}

const FORBIDDEN_SKILL_DIRS = new Set(['evals', 'tests', '__tests__']);
const FORBIDDEN_SKILL_FILE_RE = /\.(test|spec)\.[^.]+$/i;
const FENCED_CODE_BLOCK_RE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))/gm;
const MARKDOWN_LINK_RE = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;

function validateSkillLinks(skill, errors) {
  const bodyWithoutCode = skill.body.replace(FENCED_CODE_BLOCK_RE, '');
  let match;
  MARKDOWN_LINK_RE.lastIndex = 0;

  while ((match = MARKDOWN_LINK_RE.exec(bodyWithoutCode)) !== null) {
    let rawTarget = match[1].trim();
    if (!rawTarget) {
      continue;
    }

    if (rawTarget.startsWith('<') && rawTarget.endsWith('>')) {
      rawTarget = rawTarget.slice(1, -1).trim();
    } else {
      const titleMatch = rawTarget.match(/^(\S+)\s+(?:"[^"]*"|'[^']*'|\([^)]*\))$/);
      if (titleMatch) {
        rawTarget = titleMatch[1];
      }
    }

    if (!rawTarget || /^(https?:\/\/|mailto:|#)/i.test(rawTarget)) {
      continue;
    }

    let cleanTarget = rawTarget.split('#')[0].split('?')[0].trim();
    if (!cleanTarget) {
      continue;
    }

    try {
      cleanTarget = decodeURIComponent(cleanTarget);
    } catch {
      // Keep original cleanTarget if URI decoding fails
    }

    try {
      const resolved = resolveInside(skill.dirPath, cleanTarget);
      if (!fs.existsSync(resolved)) {
        errors.push(`[${skill.dirName}] Broken relative link in SKILL.md: "${rawTarget}"`);
      }
    } catch (err) {
      errors.push(
        `[${skill.dirName}] Broken relative link in SKILL.md: "${rawTarget}" (${err.message})`
      );
    }
  }
}

function collectMjsFiles(dirPath, files = []) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectMjsFiles(fullPath, files);
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      files.push(fullPath);
    }
  }
  return files;
}

function validateMjsSyntax(dirPath, labelPrefix, errors) {
  if (!fs.existsSync(dirPath)) {
    return;
  }

  const mjsFiles = collectMjsFiles(dirPath);
  for (const filePath of mjsFiles) {
    const relPath = path.relative(dirPath, filePath);
    const res = spawnSync(process.execPath, ['--check', filePath], {
      encoding: 'utf8',
      shell: false,
    });

    if (res.error) {
      errors.push(`[${labelPrefix}] Failed to syntax-check ${relPath}: ${res.error.message}`);
    } else if (res.status !== 0) {
      const detail = (res.stderr || res.stdout || '').trim();
      errors.push(`[${labelPrefix}] Syntax error in ${relPath}: ${detail}`);
    }
  }
}

function checkNoTestContentInSkill(dirPath, skillName, errors, rootSkillDir = dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(rootSkillDir, fullPath);
    if (entry.isDirectory()) {
      if (FORBIDDEN_SKILL_DIRS.has(entry.name)) {
        errors.push(
          `[${skillName}] Forbidden test/eval directory inside skill: "${relPath}" (move evals to root evals/${skillName}/)`
        );
        continue;
      }
      checkNoTestContentInSkill(fullPath, skillName, errors, rootSkillDir);
    } else if (entry.isFile() && FORBIDDEN_SKILL_FILE_RE.test(entry.name)) {
      errors.push(
        `[${skillName}] Forbidden test/spec file inside skill: "${relPath}" (skills/ must not contain test files)`
      );
    }
  }
}

function validateCasesFile(repoRoot, skill, errors) {
  const casesPath = path.join(repoRoot, 'evals', 'cases', `${skill.dirName}.json`);
  const fixturesDir = path.join(repoRoot, 'evals', 'fixtures', skill.dirName);
  if (!fs.existsSync(casesPath)) {
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(casesPath, 'utf8'));
  } catch (err) {
    errors.push(`[${skill.dirName}] Invalid JSON in evals/cases/${skill.dirName}.json: ${err.message}`);
    return;
  }

  if (parsed && parsed.skill_name !== undefined && parsed.skill_name !== skill.dirName) {
    errors.push(
      `[${skill.dirName}] evals/cases/${skill.dirName}.json "skill_name" ("${parsed.skill_name}") must match "${skill.dirName}"`
    );
  }

  if (!parsed || !Array.isArray(parsed.cases) || parsed.cases.length === 0) {
    errors.push(`[${skill.dirName}] evals/cases/${skill.dirName}.json must contain a non-empty "cases" array`);
    return;
  }

  const seenIds = new Set();
  for (let i = 0; i < parsed.cases.length; i += 1) {
    const c = parsed.cases[i];
    const label = `[${skill.dirName}] evals/cases/${skill.dirName}.json cases[${i}]`;

    if (!c || typeof c !== 'object' || Array.isArray(c)) {
      errors.push(`${label} must be an object`);
      continue;
    }

    if (typeof c.id !== 'string' || c.id.trim() === '') {
      errors.push(`${label} must have a non-empty string "id"`);
    } else if (seenIds.has(c.id)) {
      errors.push(`${label} has duplicate id "${c.id}"`);
    } else {
      seenIds.add(c.id);
    }

    if (typeof c.prompt !== 'string' || c.prompt.trim() === '') {
      errors.push(`${label} must have a non-empty string "prompt"`);
    }

    for (const forbidden of DISALLOWED_AI_GRADING_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(c, forbidden)) {
        errors.push(`${label} specifies disallowed AI/LLM self-grading field "${forbidden}"`);
      }
    }

    const hasVerifyScript = typeof c.verifyScript === 'string' && c.verifyScript.trim() !== '';
    const hasChecks = Array.isArray(c.checks) && c.checks.length > 0;

    if (!hasVerifyScript && !hasChecks) {
      errors.push(`${label} must define deterministic "verifyScript" or non-empty "checks" array`);
    }

    if (hasVerifyScript) {
      try {
        const resolved = resolveInside(fixturesDir, c.verifyScript);
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          errors.push(`${label} verifyScript not found on disk: evals/fixtures/${skill.dirName}/${c.verifyScript}`);
        }
      } catch (err) {
        errors.push(`${label} invalid verifyScript "${c.verifyScript}": ${err.message}`);
      }
    }

    if (c.checks !== undefined) {
      if (!Array.isArray(c.checks)) {
        errors.push(`${label} "checks" must be an array when provided`);
      } else {
        validateDeterministicChecks(c.checks, label, errors);
      }
    }
  }
}

function main() {
  const repoRoot = process.cwd();
  const errors = [];
  const warnings = [];

  const skills = discoverSkills(repoRoot, {
    onError: (dirName, err) => {
      errors.push(`[${dirName}] ${err.message}`);
    },
  });

  if (skills.length === 0 && errors.length === 0) {
    console.error('Error: No skills found under skills/');
    process.exit(1);
  }

  for (const skill of skills) {
    const { name, description } = skill.frontmatter;

    if (typeof name !== 'string' || name.trim() === '') {
      errors.push(`[${skill.dirName}] Missing frontmatter "name"`);
    } else {
      if (!SKILL_NAME_RE.test(name)) {
        errors.push(
          `[${skill.dirName}] Frontmatter "name" ("${name}") must match ${SKILL_NAME_RE}`
        );
      }
      if (name.length > 64) {
        errors.push(`[${skill.dirName}] Frontmatter "name" exceeds 64 characters`);
      }
      if (name !== skill.dirName) {
        errors.push(
          `[${skill.dirName}] Frontmatter "name" ("${name}") must match directory name "${skill.dirName}"`
        );
      }
    }

    if (typeof description !== 'string' || description.trim() === '') {
      errors.push(`[${skill.dirName}] Missing or empty frontmatter "description"`);
    } else {
      if (description.length > 1024) {
        errors.push(`[${skill.dirName}] Frontmatter "description" exceeds 1024 characters`);
      }
      if (description.trim().length < 20) {
        errors.push(
          `[${skill.dirName}] Frontmatter "description" is too short (< 20 chars); must state what the skill does and when to use it`
        );
      } else if (!TRIGGER_CUE_RE.test(description)) {
        warnings.push(
          `[${skill.dirName}] Frontmatter "description" may lack a clear trigger condition (e.g. "Use when ...")`
        );
      }
    }

    if (skill.lineCount > 500) {
      errors.push(
        `[${skill.dirName}] SKILL.md has ${skill.lineCount} lines (exceeds 500-line hard limit)`
      );
    } else if (skill.lineCount > 250) {
      warnings.push(
        `[${skill.dirName}] SKILL.md has ${skill.lineCount} lines (exceeds 250-line budget; consider moving details to references/)`
      );
    }

    checkNoTestContentInSkill(skill.dirPath, skill.dirName, errors);
    validateSkillLinks(skill, errors);
    validateMjsSyntax(path.join(skill.dirPath, 'scripts'), `${skill.dirName}/scripts`, errors);
    validateMjsSyntax(
      path.join(repoRoot, 'evals', 'fixtures', skill.dirName),
      `evals/fixtures/${skill.dirName}`,
      errors
    );
    validateCasesFile(repoRoot, skill, errors);
  }

  const knownSkillNames = new Set(skills.map((s) => s.dirName));
  const casesDir = path.join(repoRoot, 'evals', 'cases');
  if (fs.existsSync(casesDir)) {
    for (const entry of fs.readdirSync(casesDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        const skillName = entry.name.slice(0, -'.json'.length);
        if (!knownSkillNames.has(skillName)) {
          errors.push(
            `[evals/cases/${entry.name}] Orphan eval case file: no matching skill at skills/${skillName}/`
          );
        }
      }
    }
  }

  const fixturesRoot = path.join(repoRoot, 'evals', 'fixtures');
  if (fs.existsSync(fixturesRoot)) {
    for (const entry of fs.readdirSync(fixturesRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !knownSkillNames.has(entry.name)) {
        errors.push(
          `[evals/fixtures/${entry.name}] Orphan fixture directory: no matching skill at skills/${entry.name}/`
        );
      }
    }
  }

  for (const warning of warnings) {
    console.warn(`WARN: ${warning}`);
  }

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`ERROR: ${error}`);
    }
    process.exit(1);
  }

  console.log(`Validated ${skills.length} skill(s) successfully.`);
}

main();
