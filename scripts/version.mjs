import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function parseSemver(version) {
  if (typeof version !== 'string') {
    throw new Error('Version must be a string');
  }
  const match = SEMVER_RE.exec(version.trim());
  if (!match) {
    throw new Error(`Invalid SemVer "${version}"`);
  }
  return {
    raw: version.trim(),
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
    build: match[5] || '',
  };
}

function comparePrereleaseIdentifiers(aId, bId) {
  const aNum = /^\d+$/.test(aId);
  const bNum = /^\d+$/.test(bId);
  if (aNum && bNum) {
    const diff = Number(aId) - Number(bId);
    return diff === 0 ? 0 : diff > 0 ? 1 : -1;
  }
  if (aNum) {
    return -1;
  }
  if (bNum) {
    return 1;
  }
  if (aId === bId) {
    return 0;
  }
  return aId > bId ? 1 : -1;
}

export function compareSemver(a, b) {
  const pa = typeof a === 'string' ? parseSemver(a) : a;
  const pb = typeof b === 'string' ? parseSemver(b) : b;

  for (const field of ['major', 'minor', 'patch']) {
    if (pa[field] !== pb[field]) {
      return pa[field] > pb[field] ? 1 : -1;
    }
  }

  const aHasPre = pa.prerelease.length > 0;
  const bHasPre = pb.prerelease.length > 0;
  if (!aHasPre && !bHasPre) {
    return 0;
  }
  if (!aHasPre) {
    return 1;
  }
  if (!bHasPre) {
    return -1;
  }

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    if (i >= pa.prerelease.length) {
      return -1;
    }
    if (i >= pb.prerelease.length) {
      return 1;
    }
    const cmp = comparePrereleaseIdentifiers(pa.prerelease[i], pb.prerelease[i]);
    if (cmp !== 0) {
      return cmp;
    }
  }
  return 0;
}

export function computeNextVersion(currentVersion, target) {
  const current = parseSemver(currentVersion);
  if (target === 'patch') {
    return `${current.major}.${current.minor}.${current.patch + 1}`;
  }
  if (target === 'minor') {
    return `${current.major}.${current.minor + 1}.0`;
  }
  if (target === 'major') {
    return `${current.major + 1}.0.0`;
  }
  return parseSemver(target).raw;
}

function readPackageJson(cwd) {
  const pkgPath = path.join(cwd, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error(`package.json not found in ${cwd}`);
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return { pkgPath, pkg };
}

export function getLatestVersionTag(cwd) {
  const res = spawnSync('git', ['tag', '--list', 'v*', '--sort=-v:refname'], {
    cwd,
    encoding: 'utf8',
    shell: false,
  });

  if (res.error || res.status !== 0) {
    return { isGitRepo: false, latestTag: null, tags: [] };
  }

  const tags = (res.stdout || '')
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);

  return {
    isGitRepo: true,
    latestTag: tags[0] || null,
    tags,
  };
}

function runNodeCheck(scriptPath, args, cwd, label, errors) {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: 'utf8',
    shell: false,
  });
  if (res.error) {
    errors.push(`${label} failed to run: ${res.error.message}`);
  } else if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim();
    errors.push(`${label} failed (exit ${res.status})${detail ? `: ${detail}` : ''}`);
  }
}

export function runAudit({ cwd = process.cwd(), fast = false, strictGit = false } = {}) {
  const errors = [];
  const warnings = [];
  let version = null;

  try {
    const { pkg } = readPackageJson(cwd);
    version = pkg.version;
    parseSemver(version);
  } catch (err) {
    errors.push(err.message);
  }

  const tagInfo = getLatestVersionTag(cwd);
  if (!tagInfo.isGitRepo) {
    warnings.push('Not a git repository (skipping git tag check)');
  } else if (!tagInfo.latestTag) {
    warnings.push('No v* git tags found yet');
  } else if (version && tagInfo.latestTag !== `v${version}`) {
    errors.push(
      `Latest git tag "${tagInfo.latestTag}" does not match package.json version "${version}"`
    );
  }

  if (strictGit) {
    const statusRes = spawnSync('git', ['status', '--porcelain'], {
      cwd,
      encoding: 'utf8',
      shell: false,
    });
    if (statusRes.error || statusRes.status !== 0) {
      errors.push('Unable to check git working tree status (--strict-git)');
    } else if ((statusRes.stdout || '').trim() !== '') {
      errors.push('Working tree is not clean (--strict-git)');
    }
  }

  if (!fast) {
    runNodeCheck(
      path.join(TOOL_ROOT, 'scripts', 'validate-skills.mjs'),
      [],
      cwd,
      'validate-skills',
      errors
    );
    runNodeCheck(
      path.join(TOOL_ROOT, 'scripts', 'sync-catalog.mjs'),
      ['--check'],
      cwd,
      'sync-catalog --check',
      errors
    );

    const testsDir = path.join(cwd, 'tests');
    if (fs.existsSync(testsDir)) {
      const testFiles = fs
        .readdirSync(testsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.test.mjs'))
        .map((e) => path.join('tests', e.name))
        .sort();

      if (testFiles.length > 0) {
        const testRes = spawnSync(process.execPath, ['--test', ...testFiles], {
          cwd,
          encoding: 'utf8',
          shell: false,
        });
        if (testRes.error) {
          errors.push(`node --test failed to run: ${testRes.error.message}`);
        } else if (testRes.status !== 0) {
          const detail = (testRes.stderr || testRes.stdout || '').trim();
          errors.push(`node --test failed (exit ${testRes.status})${detail ? `: ${detail}` : ''}`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    version,
    latestTag: tagInfo.latestTag,
    warnings,
    errors,
  };
}

function printUsage() {
  console.log(
    'Usage: node scripts/version.mjs [--check | --audit [--fast] [--strict-git] [--json] | --bump <patch|minor|major|X.Y.Z> [--dry-run] [--skip-audit]]'
  );
}

function parseCliArgs(argv) {
  const opts = {
    mode: 'check',
    fast: false,
    strictGit: false,
    json: false,
    dryRun: false,
    skipAudit: false,
    bumpTarget: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--check') {
      opts.mode = 'check';
    } else if (arg === '--audit') {
      opts.mode = 'audit';
    } else if (arg === '--bump') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        console.error('ERROR: --bump requires a target (patch|minor|major|X.Y.Z)');
        printUsage();
        process.exit(1);
      }
      opts.mode = 'bump';
      opts.bumpTarget = next;
      i += 1;
    } else if (arg === '--fast') {
      opts.fast = true;
    } else if (arg === '--strict-git') {
      opts.strictGit = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--skip-audit') {
      opts.skipAudit = true;
    } else {
      console.error(`ERROR: Unknown argument "${arg}"`);
      printUsage();
      process.exit(1);
    }
  }

  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    process.exit(0);
  }

  const cwd = process.cwd();

  if (opts.mode === 'check') {
    const { pkg } = readPackageJson(cwd);
    const tagInfo = getLatestVersionTag(cwd);
    const tagSummary = tagInfo.latestTag ? `latest tag: ${tagInfo.latestTag}` : 'no v* git tags';
    console.log(`Version: ${pkg.version} (${tagSummary})`);
    process.exit(0);
  }

  if (opts.mode === 'audit') {
    const result = runAudit({ cwd, fast: opts.fast, strictGit: opts.strictGit });
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    }

    for (const warning of result.warnings) {
      console.warn(`WARN: ${warning}`);
    }
    if (!result.ok) {
      for (const error of result.errors) {
        console.error(`ERROR: ${error}`);
      }
      process.exit(1);
    }

    const tagSummary = result.latestTag ? ` (tag ${result.latestTag})` : '';
    console.log(`Version audit passed for ${result.version}${tagSummary}.`);
    process.exit(0);
  }

  if (opts.mode === 'bump') {
    const { pkgPath, pkg } = readPackageJson(cwd);
    let currentVersion;
    let nextVersion;
    try {
      currentVersion = parseSemver(pkg.version).raw;
      nextVersion = computeNextVersion(currentVersion, opts.bumpTarget);
    } catch (err) {
      console.error(`ERROR: ${err.message}`);
      process.exit(1);
    }

    if (compareSemver(nextVersion, currentVersion) <= 0) {
      console.error(
        `ERROR: Target version "${nextVersion}" must be greater than current version "${currentVersion}"`
      );
      process.exit(1);
    }

    if (!opts.skipAudit) {
      const audit = runAudit({ cwd, fast: false, strictGit: false });
      for (const warning of audit.warnings) {
        console.warn(`WARN: ${warning}`);
      }
      if (!audit.ok) {
        for (const error of audit.errors) {
          console.error(`ERROR: ${error}`);
        }
        process.exit(1);
      }
    }

    if (opts.dryRun) {
      console.log(`Dry run: ${currentVersion} -> ${nextVersion} (package.json not modified)`);
      process.exit(0);
    }

    pkg.version = nextVersion;
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    console.log(`Bumped version: ${currentVersion} -> ${nextVersion}`);
  }
}

const isCliEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  main();
}
