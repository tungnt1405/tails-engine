import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_SCRIPT = path.join(REPO_ROOT, 'scripts', 'version.mjs');

function runGit(cwd, args) {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', shell: false });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${res.stderr}`);
  }
  return res.stdout.trim();
}

function createVersionFixtureRepo(version, { withGit = false, tag = null } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-version-'));
  fs.writeFileSync(
    path.join(tmpDir, 'package.json'),
    JSON.stringify({ name: 'fixture-repo', version, type: 'module' }, null, 2) + '\n',
    'utf8'
  );

  const skillDir = path.join(tmpDir, 'skills', 'demo-skill');
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(
    path.join(skillDir, 'SKILL.md'),
    '---\nname: demo-skill\ndescription: Use when testing version tooling.\n---\n# Demo\n',
    'utf8'
  );

  const readme = [
    '# Fixture',
    '',
    '<!-- SKILLS_TABLE:START -->',
    '| Skill | Description | Install |',
    '| --- | --- | --- |',
    '| `demo-skill` | Use when testing version tooling. | `npx skills add tungnt1405/tails-engine --skill demo-skill` |',
    '<!-- SKILLS_TABLE:END -->',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(tmpDir, 'README.md'), readme, 'utf8');

  if (withGit) {
    runGit(tmpDir, ['init']);
    runGit(tmpDir, ['add', '.']);
    runGit(tmpDir, [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      'commit',
      '-m',
      'init',
    ]);
    if (tag) {
      runGit(tmpDir, ['tag', tag]);
    }
  }

  return tmpDir;
}

function runVersionCli(cwd, args) {
  return spawnSync(process.execPath, [VERSION_SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
    shell: false,
  });
}

describe('version.mjs', () => {
  it('version:check prints current package.json version', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      const res = runVersionCli(tmpDir, ['--check']);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /0\.1\.0/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit passes on valid SemVer with no git tags (warns about missing tag)', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0', { withGit: true });
    try {
      const res = runVersionCli(tmpDir, ['--audit', '--fast']);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout + res.stderr, /no v\* git tag/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit fails on invalid SemVer in package.json', () => {
    const tmpDir = createVersionFixtureRepo('not-a-semver');
    try {
      const res = runVersionCli(tmpDir, ['--audit', '--fast']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Invalid SemVer/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit fails when latest v* git tag does not match package.json version', () => {
    const tmpDir = createVersionFixtureRepo('0.2.0', { withGit: true, tag: 'v0.1.0' });
    try {
      const res = runVersionCli(tmpDir, ['--audit', '--fast']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /v0\.1\.0.*0\.2\.0|does not match/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit passes when latest v* git tag matches package.json version', () => {
    const tmpDir = createVersionFixtureRepo('0.2.0', { withGit: true, tag: 'v0.2.0' });
    try {
      const res = runVersionCli(tmpDir, ['--audit', '--fast']);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /v0\.2\.0/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:bump patch/minor/major/explicit increments version in package.json', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      let res = runVersionCli(tmpDir, ['--bump', 'patch', '--skip-audit']);
      assert.equal(res.status, 0, res.stderr);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.1.1');

      res = runVersionCli(tmpDir, ['--bump', 'minor', '--skip-audit']);
      assert.equal(res.status, 0, res.stderr);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.2.0');

      res = runVersionCli(tmpDir, ['--bump', 'major', '--skip-audit']);
      assert.equal(res.status, 0, res.stderr);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '1.0.0');

      res = runVersionCli(tmpDir, ['--bump', '2.3.4-beta.1', '--skip-audit']);
      assert.equal(res.status, 0, res.stderr);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '2.3.4-beta.1');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:bump --dry-run prints next version without modifying package.json', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      const res = runVersionCli(tmpDir, ['--bump', 'minor', '--dry-run', '--skip-audit']);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /0\.2\.0/);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.1.0');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:bump rejects downgrade or equal version (e.g. 0.1.0 -> 0.0.9 or 0.1.0)', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      const downgrade = runVersionCli(tmpDir, ['--bump', '0.0.9', '--skip-audit']);
      assert.equal(downgrade.status, 1);
      assert.match(downgrade.stderr, /greater than/i);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.1.0');

      const equal = runVersionCli(tmpDir, ['--bump', '0.1.0', '--skip-audit']);
      assert.equal(equal.status, 1);
      assert.match(equal.stderr, /greater than/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:bump rejects malformed SemVer targets before touching package.json', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      for (const badTarget of ['v0.2.0', '1.2', 'invalid']) {
        const res = runVersionCli(tmpDir, ['--bump', badTarget, '--skip-audit']);
        assert.equal(res.status, 1);
        assert.match(res.stderr, /Invalid SemVer/i);
        assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.1.0');
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit without --fast runs validate-skills and sync-catalog checks', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      const passRes = runVersionCli(tmpDir, ['--audit']);
      assert.equal(passRes.status, 0, passRes.stderr);

      fs.writeFileSync(path.join(tmpDir, 'README.md'), 'stale readme\n', 'utf8');
      const failRes = runVersionCli(tmpDir, ['--audit']);
      assert.equal(failRes.status, 1);
      assert.match(failRes.stderr, /sync-catalog --check failed/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:bump without --skip-audit aborts without modifying package.json when audit fails', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0');
    try {
      fs.writeFileSync(path.join(tmpDir, 'README.md'), 'stale readme\n', 'utf8');
      const res = runVersionCli(tmpDir, ['--bump', 'patch']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /sync-catalog --check failed/i);
      assert.equal(JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8')).version, '0.1.0');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('version:audit supports --strict-git and --json', () => {
    const tmpDir = createVersionFixtureRepo('0.1.0', { withGit: true, tag: 'v0.1.0' });
    try {
      const cleanJson = runVersionCli(tmpDir, ['--audit', '--fast', '--strict-git', '--json']);
      assert.equal(cleanJson.status, 0, cleanJson.stderr);
      const cleanParsed = JSON.parse(cleanJson.stdout);
      assert.equal(cleanParsed.ok, true);
      assert.equal(cleanParsed.version, '0.1.0');
      assert.equal(cleanParsed.latestTag, 'v0.1.0');

      fs.writeFileSync(path.join(tmpDir, 'dirty.txt'), 'untracked\n', 'utf8');
      const dirtyJson = runVersionCli(tmpDir, ['--audit', '--fast', '--strict-git', '--json']);
      assert.equal(dirtyJson.status, 1);
      const dirtyParsed = JSON.parse(dirtyJson.stdout);
      assert.equal(dirtyParsed.ok, false);
      assert.ok(dirtyParsed.errors.some((e) => /not clean/i.test(e)));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
