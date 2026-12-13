import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SYNC_SCRIPT = path.join(REPO_ROOT, 'scripts', 'sync-catalog.mjs');

function setupFixtureRepo(readmeContent) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-sync-'));
  const skillDir = path.join(tmpDir, 'skills', 'demo-skill');
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(
    path.join(skillDir, 'SKILL.md'),
    '---\nname: demo-skill\ndescription: Use when testing catalog sync.\n---\n# Demo\n',
    'utf8'
  );
  fs.writeFileSync(path.join(tmpDir, 'README.md'), readmeContent, 'utf8');
  return tmpDir;
}

describe('sync-catalog.mjs', () => {
  it('exits 1 on --check when README.md is out of sync, updates it without --check, then exits 0 on --check', () => {
    const initialReadme = [
      '# Repo',
      '',
      '<!-- SKILLS_TABLE:START -->',
      'stale content',
      '<!-- SKILLS_TABLE:END -->',
      '',
    ].join('\n');

    const tmpDir = setupFixtureRepo(initialReadme);
    try {
      const checkBefore = spawnSync(process.execPath, [SYNC_SCRIPT, '--check'], {
        cwd: tmpDir,
        encoding: 'utf8',
        shell: false,
      });
      assert.equal(checkBefore.status, 1);
      assert.match(checkBefore.stderr, /out of sync/i);

      const syncRun = spawnSync(process.execPath, [SYNC_SCRIPT], {
        cwd: tmpDir,
        encoding: 'utf8',
        shell: false,
      });
      assert.equal(syncRun.status, 0);

      const updatedReadme = fs.readFileSync(path.join(tmpDir, 'README.md'), 'utf8');
      assert.match(updatedReadme, /\| `demo-skill` \| Use when testing catalog sync\. \|/);
      assert.match(updatedReadme, /<!-- SKILLS_TABLE:START -->/);
      assert.match(updatedReadme, /<!-- SKILLS_TABLE:END -->/);

      const checkAfter = spawnSync(process.execPath, [SYNC_SCRIPT, '--check'], {
        cwd: tmpDir,
        encoding: 'utf8',
        shell: false,
      });
      assert.equal(checkAfter.status, 0);
      assert.match(checkAfter.stdout, /in sync/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
