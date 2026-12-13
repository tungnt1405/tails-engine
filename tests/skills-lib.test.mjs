import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SKILL_NAME_RE,
  discoverSkills,
  parseFrontmatter,
  resolveInside,
} from '../scripts/lib/skills.mjs';

describe('SKILL_NAME_RE', () => {
  it('matches valid kebab-case skill names and rejects invalid ones', () => {
    assert.equal(SKILL_NAME_RE.test('tester-spec'), true);
    assert.equal(SKILL_NAME_RE.test('a1'), true);
    assert.equal(SKILL_NAME_RE.test('Bad-Name'), false);
    assert.equal(SKILL_NAME_RE.test('bad_name'), false);
    assert.equal(SKILL_NAME_RE.test('-leading-dash'), false);
    assert.equal(SKILL_NAME_RE.test('trailing-dash-'), false);
  });
});

describe('parseFrontmatter', () => {
  it('parses valid frontmatter and body', () => {
    const md = [
      '---',
      'name: my-skill',
      'description: "Use when testing frontmatter parsing."',
      '---',
      '# Heading',
      'Body line',
      '',
    ].join('\n');

    const res = parseFrontmatter(md);
    assert.equal(res.frontmatter.name, 'my-skill');
    assert.equal(res.frontmatter.description, 'Use when testing frontmatter parsing.');
    assert.equal(res.body, '# Heading\nBody line\n');
    assert.equal(res.lineCount, 6);
  });

  it('normalizes CRLF line endings', () => {
    const md = '---\r\nname: crlf-skill\r\ndescription: Use when testing CRLF.\r\n---\r\nBody\r\n';
    const res = parseFrontmatter(md);
    assert.equal(res.frontmatter.name, 'crlf-skill');
    assert.equal(res.frontmatter.description, 'Use when testing CRLF.');
    assert.equal(res.body, 'Body\n');
  });

  it('supports block scalars (| and >)', () => {
    const md = [
      '---',
      'name: block-skill',
      'description: |',
      '  Line one.',
      '  Line two.',
      'summary: >',
      '  Folded line.',
      '---',
      'Body',
    ].join('\n');

    const res = parseFrontmatter(md);
    assert.equal(res.frontmatter.description, 'Line one.\nLine two.');
    assert.equal(res.frontmatter.summary, 'Folded line.');
  });

  it('isolates nested maps so indented keys do not overwrite top-level keys', () => {
    const md = [
      '---',
      'name: outer-skill',
      'metadata:',
      '  name: inner-name',
      '  author: someone',
      'description: Use when testing nested map isolation.',
      '---',
      'Body',
    ].join('\n');

    const res = parseFrontmatter(md);
    assert.equal(res.frontmatter.name, 'outer-skill');
    assert.equal(res.frontmatter.description, 'Use when testing nested map isolation.');
  });

  it('throws when opening or closing --- delimiter is missing', () => {
    assert.throws(
      () => parseFrontmatter('name: no-opening\n---\nBody'),
      /opening "---"/
    );
    assert.throws(
      () => parseFrontmatter('---\nname: no-closing\nBody'),
      /closing "---"/
    );
  });
});

describe('resolveInside', () => {
  it('resolves valid relative paths inside baseDir', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-resolve-'));
    try {
      const resolved = resolveInside(tmpDir, 'references/guide.md');
      assert.equal(resolved, path.join(tmpDir, 'references', 'guide.md'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws on path traversal outside baseDir', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-resolve-'));
    try {
      assert.throws(() => resolveInside(tmpDir, '../escape.txt'), /escapes base directory/);
      assert.throws(() => resolveInside(tmpDir, 'a/../../escape.txt'), /escapes base directory/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('respects allowEqual option', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-resolve-'));
    try {
      assert.throws(() => resolveInside(tmpDir, '.'), /escapes base directory/);
      assert.equal(resolveInside(tmpDir, '.', { allowEqual: true }), path.resolve(tmpDir));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws when a symlink escapes baseDir', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-resolve-sym-'));
    const baseDir = path.join(tmpDir, 'base');
    const outsideFile = path.join(tmpDir, 'secret.txt');
    fs.mkdirSync(baseDir);
    fs.writeFileSync(outsideFile, 'secret', 'utf8');
    fs.symlinkSync(outsideFile, path.join(baseDir, 'leak.txt'));

    try {
      assert.throws(() => resolveInside(baseDir, 'leak.txt'), /Symlink .* escapes base directory/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('discoverSkills', () => {
  it('discovers valid skills and reports invalid ones via onError', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-discover-'));
    try {
      const validDir = path.join(tmpDir, 'skills', 'alpha-skill');
      const invalidDir = path.join(tmpDir, 'skills', 'broken-skill');
      fs.mkdirSync(validDir, { recursive: true });
      fs.mkdirSync(invalidDir, { recursive: true });

      fs.writeFileSync(
        path.join(validDir, 'SKILL.md'),
        '---\nname: alpha-skill\ndescription: Use when testing discovery.\n---\n# Alpha\n',
        'utf8'
      );
      fs.writeFileSync(path.join(invalidDir, 'SKILL.md'), 'no frontmatter here\n', 'utf8');

      const errors = [];
      const skills = discoverSkills(tmpDir, {
        onError: (dirName, err) => errors.push({ dirName, message: err.message }),
      });

      assert.equal(skills.length, 1);
      assert.equal(skills[0].dirName, 'alpha-skill');
      assert.equal(skills[0].frontmatter.name, 'alpha-skill');
      assert.equal(errors.length, 1);
      assert.equal(errors[0].dirName, 'broken-skill');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
