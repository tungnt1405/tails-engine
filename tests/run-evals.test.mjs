import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVAL_SCRIPT = path.join(REPO_ROOT, 'scripts', 'run-evals.mjs');

describe('run-evals.mjs', () => {
  it('lists cases with --skill tester-spec --dry-run and exits 0', () => {
    const res = spawnSync(
      process.execPath,
      [EVAL_SCRIPT, '--skill', 'tester-spec', '--dry-run'],
      { cwd: REPO_ROOT, encoding: 'utf8', shell: false }
    );
    assert.equal(res.status, 0);
    assert.match(res.stdout, /Skill: tester-spec/);
    assert.match(res.stdout, /Listed \d+ eval case\(s\)/);
  });

  it('exits 1 when --run is passed without --runner', () => {
    const res = spawnSync(
      process.execPath,
      [EVAL_SCRIPT, '--skill', 'tester-spec', '--run'],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        shell: false,
        env: { ...process.env, TAILS_EVAL_RUNNER: '' },
      }
    );
    assert.equal(res.status, 1);
    assert.match(res.stderr, /--run requires --runner/);
  });

  it('evaluates built-in checks (fileExists, fileNonEmpty, fileContains, fileMatches) in A/B mode', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-evals-'));
    try {
      const skillDir = path.join(tmpDir, 'skills', 'sample-skill');
      const casesDir = path.join(tmpDir, 'evals', 'cases');
      fs.mkdirSync(skillDir, { recursive: true });
      fs.mkdirSync(casesDir, { recursive: true });

      fs.writeFileSync(
        path.join(skillDir, 'SKILL.md'),
        '---\nname: sample-skill\ndescription: Use when testing built-in eval checks.\n---\n# Sample\n',
        'utf8'
      );

      fs.writeFileSync(
        path.join(casesDir, 'sample-skill.json'),
        JSON.stringify({
          skill_name: 'sample-skill',
          cases: [
            {
              id: 'builtin-checks',
              prompt: 'Create output.txt',
              checks: [
                { type: 'fileExists', path: 'output.txt' },
                { type: 'fileNonEmpty', path: 'output.txt' },
                { type: 'fileContains', path: 'output.txt', pattern: 'hello world' },
                { type: 'fileMatches', path: 'output.txt', pattern: '^hello\\s+world\\s+\\d+$', flags: 'i' },
              ],
            },
          ],
        }),
        'utf8'
      );

      // Mock runner writes output.txt only in treatment mode so verdict is "improved"
      const mockRunnerCode =
        "const fs = require('node:fs'); if (process.env.TAILS_EVAL_MODE === 'treatment') fs.writeFileSync('output.txt', 'hello world 42');";
      const runnerCmd = `"${process.execPath}" -e "${mockRunnerCode}"`;

      const res = spawnSync(
        process.execPath,
        [EVAL_SCRIPT, '--skill', 'sample-skill', '--run', '--runner', runnerCmd],
        { cwd: tmpDir, encoding: 'utf8', shell: false }
      );

      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /\[improved\] sample-skill\/builtin-checks: baseline=0\/4, treatment=4\/4/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('exits 1 when treatment ties baseline instead of improving', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-evals-'));
    try {
      const skillDir = path.join(tmpDir, 'skills', 'sample-skill');
      const casesDir = path.join(tmpDir, 'evals', 'cases');
      fs.mkdirSync(skillDir, { recursive: true });
      fs.mkdirSync(casesDir, { recursive: true });

      fs.writeFileSync(
        path.join(skillDir, 'SKILL.md'),
        '---\nname: sample-skill\ndescription: Use when testing built-in eval checks.\n---\n# Sample\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(casesDir, 'sample-skill.json'),
        JSON.stringify({
          skill_name: 'sample-skill',
          cases: [
            {
              id: 'neutral-case',
              prompt: 'Create output.txt',
              checks: [{ type: 'fileContains', path: 'output.txt', pattern: 'hello world' }],
            },
          ],
        }),
        'utf8'
      );

      // Both arms produce the same artifact, so the verdict is neutral.
      const mockRunnerCode =
        "const fs = require('node:fs'); fs.writeFileSync('output.txt', 'hello world');";
      const runnerCmd = `"${process.execPath}" -e "${mockRunnerCode}"`;

      const res = spawnSync(
        process.execPath,
        [EVAL_SCRIPT, '--skill', 'sample-skill', '--run', '--runner', runnerCmd],
        { cwd: tmpDir, encoding: 'utf8', shell: false }
      );

      assert.equal(res.status, 1);
      assert.match(res.stdout, /\[neutral\]/);
      assert.match(res.stdout, /TARGET MISSED/);
      assert.match(res.stderr, /Aggregate target missed/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('exits 1 when treatment improves but stays at or below 90%', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-evals-'));
    try {
      const skillDir = path.join(tmpDir, 'skills', 'sample-skill');
      const casesDir = path.join(tmpDir, 'evals', 'cases');
      fs.mkdirSync(skillDir, { recursive: true });
      fs.mkdirSync(casesDir, { recursive: true });

      fs.writeFileSync(
        path.join(skillDir, 'SKILL.md'),
        '---\nname: sample-skill\ndescription: Use when testing built-in eval checks.\n---\n# Sample\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(casesDir, 'sample-skill.json'),
        JSON.stringify({
          skill_name: 'sample-skill',
          cases: [
            {
              id: 'partial-case',
              prompt: 'Create output.txt',
              checks: [
                { type: 'fileContains', path: 'output.txt', pattern: 'hello' },
                { type: 'fileContains', path: 'output.txt', pattern: 'world' },
                { type: 'fileContains', path: 'output.txt', pattern: '42' },
                { type: 'fileContains', path: 'output.txt', pattern: 'missing' },
              ],
            },
          ],
        }),
        'utf8'
      );

      const mockRunnerCode =
        "const fs = require('node:fs'); if (process.env.TAILS_EVAL_MODE === 'treatment') fs.writeFileSync('output.txt', 'hello world 42');";
      const runnerCmd = `"${process.execPath}" -e "${mockRunnerCode}"`;

      const res = spawnSync(
        process.execPath,
        [EVAL_SCRIPT, '--skill', 'sample-skill', '--run', '--runner', runnerCmd],
        { cwd: tmpDir, encoding: 'utf8', shell: false }
      );

      assert.equal(res.status, 1);
      assert.match(res.stdout, /\[improved\]/);
      assert.match(res.stdout, /treatment=3\/4 \(75\.0%\)/);
      assert.match(res.stdout, /TARGET MISSED/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
