import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VALIDATE_SCRIPT = path.join(REPO_ROOT, 'scripts', 'validate-skills.mjs');

function createFixtureSkill(tmpDir, skillName, skillMdBody, files = {}) {
  const skillDir = path.join(tmpDir, 'skills', skillName);
  fs.mkdirSync(skillDir, { recursive: true });
  const content = [
    '---',
    `name: ${skillName}`,
    'description: Use when testing skill validation checks.',
    '---',
    skillMdBody,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), content, 'utf8');

  for (const [relPath, fileContent] of Object.entries(files)) {
    const fullPath = path.join(tmpDir, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, fileContent, 'utf8');
  }
}

function runValidate(cwd) {
  return spawnSync(process.execPath, [VALIDATE_SCRIPT], {
    cwd,
    encoding: 'utf8',
    shell: false,
  });
}

describe('validate-skills.mjs', () => {
  it('passes for valid skill with existing relative link and valid .mjs script', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-ok-'));
    try {
      createFixtureSkill(
        tmpDir,
        'valid-skill',
        'See [guide](references/guide.md#intro?foo=1) for details.',
        {
          'skills/valid-skill/references/guide.md': '# Guide\n',
          'skills/valid-skill/scripts/helper.mjs': 'export const ok = 1;\n',
          'evals/fixtures/valid-skill/verify.mjs': 'console.log(JSON.stringify({ passed: 1, total: 1 }));\n',
        }
      );

      const res = runValidate(tmpDir);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /Validated 1 skill\(s\) successfully\./);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when SKILL.md links to missing relative file (references/missing.md)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-missing-'));
    try {
      createFixtureSkill(
        tmpDir,
        'missing-link-skill',
        'See [missing](references/missing.md) for details.'
      );

      const res = runValidate(tmpDir);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Broken relative link in SKILL\.md: "references\/missing\.md"/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when SKILL.md link traverses outside skill directory (../other/secret.md)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-trav-'));
    try {
      createFixtureSkill(
        tmpDir,
        'traversal-skill',
        'See [secret](../other/secret.md) for details.',
        {
          'skills/other/SKILL.md': '---\nname: other\ndescription: Use when testing other skill.\n---\n# Other\n',
          'skills/other/secret.md': 'secret\n',
        }
      );

      const res = runValidate(tmpDir);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /traversal-skill/);
      assert.match(res.stderr, /escapes|Broken relative link/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('ignores external URLs, mailto:, anchor-only, and links inside fenced code blocks', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-ignore-'));
    try {
      const body = [
        'External: [docs](https://example.com/docs) and [http](http://example.com).',
        'Email: [mail](mailto:test@example.com).',
        'Anchor: [section](#sec).',
        '',
        '```markdown',
        '[ignored](references/does-not-exist.md)',
        '```',
        '',
        '~~~md',
        '[also-ignored](../outside/nope.md)',
        '~~~',
      ].join('\n');

      createFixtureSkill(tmpDir, 'ignore-links-skill', body);

      const res = runValidate(tmpDir);
      assert.equal(res.status, 0, res.stderr);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when skills/<name>/scripts/bad.mjs has a JavaScript syntax error', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-bad-script-'));
    try {
      createFixtureSkill(tmpDir, 'bad-script-skill', '# Hello', {
        'skills/bad-script-skill/scripts/bad.mjs': 'const x = (;\n',
      });

      const res = runValidate(tmpDir);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Syntax error in .*bad\.mjs/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails when evals/fixtures/<name>/bad.mjs has a JavaScript syntax error', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-val-bad-fixture-'));
    try {
      createFixtureSkill(tmpDir, 'bad-fixture-skill', '# Hello', {
        'evals/fixtures/bad-fixture-skill/bad.mjs': 'function broken( {\n',
      });

      const res = runValidate(tmpDir);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Syntax error in .*bad\.mjs/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
