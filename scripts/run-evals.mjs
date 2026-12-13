import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { discoverSkills, resolveInside } from './lib/skills.mjs';

function printUsage() {
  console.log(
    'Usage: node scripts/run-evals.mjs [--skill <name>] [--run --runner <cmd>] [--keep-temp] [--dry-run] [--help]'
  );
}

function readOptionValue(argv, index, flagName) {
  const next = argv[index + 1];
  if (!next || next.startsWith('-')) {
    console.error(`ERROR: ${flagName} requires a value`);
    printUsage();
    process.exit(1);
  }
  return next;
}

function parseCliArgs(argv) {
  const opts = {
    skill: null,
    run: false,
    runner: process.env.TAILS_EVAL_RUNNER || '',
    keepTemp: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--skill') {
      opts.skill = readOptionValue(argv, i, '--skill');
      i += 1;
    } else if (arg === '--run') {
      opts.run = true;
    } else if (arg === '--dry-run') {
      opts.run = false;
    } else if (arg === '--runner') {
      opts.runner = readOptionValue(argv, i, '--runner');
      i += 1;
    } else if (arg === '--keep-temp') {
      opts.keepTemp = true;
    } else {
      console.error(`ERROR: Unknown argument "${arg}"`);
      printUsage();
      process.exit(1);
    }
  }

  return opts;
}

/**
 * Split a command string into [bin, ...args] without invoking a shell.
 */
function splitCommand(command) {
  const tokens = [];
  let current = '';
  let quote = null;
  let hasToken = false;

  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];

    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < command.length) {
        current += command[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
    } else if (ch === '\\' && i + 1 < command.length) {
      current += command[i + 1];
      i += 1;
      hasToken = true;
    } else {
      current += ch;
      hasToken = true;
    }
  }

  if (quote) {
    throw new Error('Unbalanced quote in --runner command');
  }
  if (hasToken) {
    tokens.push(current);
  }
  return tokens;
}

function getSkillFixturesDir(repoRoot, skill) {
  return path.join(repoRoot, 'evals', 'fixtures', skill.dirName);
}

function loadSkillCases(repoRoot, skill) {
  const casesPath = path.join(repoRoot, 'evals', 'cases', `${skill.dirName}.json`);
  if (!fs.existsSync(casesPath)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(casesPath, 'utf8'));
  return Array.isArray(parsed.cases) ? parsed.cases : [];
}

function prepareTreatmentWorkspace(treatmentDir, skill) {
  // Mount the whole skill directory (SKILL.md + references/ + scripts/ + templates/)
  // so eval runs exercise the same assets an installed skill has.
  const mountedSkillDir = path.join(treatmentDir, '.agents', 'skills', skill.dirName);
  fs.mkdirSync(path.dirname(mountedSkillDir), { recursive: true });
  fs.cpSync(skill.dirPath, mountedSkillDir, { recursive: true });
}

function evaluateBuiltinCheck(check, workspaceDir) {
  let targetPath;
  try {
    targetPath = resolveInside(workspaceDir, check.path);
  } catch (err) {
    return { name: `${check.type}:${check.path}`, ok: false, message: err.message };
  }

  const exists = fs.existsSync(targetPath) && fs.statSync(targetPath).isFile();

  if (check.type === 'fileExists') {
    return {
      name: `fileExists:${check.path}`,
      ok: exists,
      message: exists ? `${check.path} exists` : `${check.path} is missing`,
    };
  }

  const content = exists ? fs.readFileSync(targetPath, 'utf8') : '';

  if (check.type === 'fileNonEmpty') {
    const ok = exists && content.trim().length > 0;
    return {
      name: `fileNonEmpty:${check.path}`,
      ok,
      message: ok ? `${check.path} is non-empty` : `${check.path} is missing or empty`,
    };
  }

  if (check.type === 'fileContains') {
    const ok = exists && content.includes(check.pattern);
    return {
      name: `fileContains:${check.path}`,
      ok,
      message: ok
        ? `${check.path} contains "${check.pattern}"`
        : `${check.path} does not contain "${check.pattern}"`,
    };
  }

  if (check.type === 'fileMatches') {
    let ok = false;
    try {
      const re = new RegExp(check.pattern, check.flags || '');
      ok = exists && re.test(content);
    } catch (err) {
      return {
        name: `fileMatches:${check.path}`,
        ok: false,
        message: `Invalid regex "${check.pattern}": ${err.message}`,
      };
    }
    return {
      name: `fileMatches:${check.path}`,
      ok,
      message: ok
        ? `${check.path} matches /${check.pattern}/`
        : `${check.path} does not match /${check.pattern}/`,
    };
  }

  return {
    name: `unknown:${check.type}`,
    ok: false,
    message: `Unsupported check type "${check.type}"`,
  };
}

function runDeterministicVerifier(repoRoot, skill, evalCase, workspaceDir, mode) {
  let passed = 0;
  let total = 0;
  const details = [];
  let infraError = false;

  if (evalCase.verifyScript) {
    const fixturesDir = getSkillFixturesDir(repoRoot, skill);
    const verifyScriptPath = resolveInside(fixturesDir, evalCase.verifyScript);
    const res = spawnSync(
      process.execPath,
      [verifyScriptPath, '--workspace', workspaceDir, '--case', String(evalCase.id)],
      { shell: false, encoding: 'utf8' }
    );

    if (res.error) {
      infraError = true;
      const msg = `Verifier spawn error (${mode}): ${res.error.message}`;
      console.error(`ERROR: ${msg}`);
      total += 1;
      details.push({ name: 'verifier-spawn', ok: false, message: msg });
    } else {
      let parsed = null;
      try {
        parsed = JSON.parse((res.stdout || '').trim());
      } catch {
        parsed = null;
      }

      if (parsed && typeof parsed.passed === 'number' && typeof parsed.total === 'number') {
        passed += parsed.passed;
        total += parsed.total;
        if (Array.isArray(parsed.details)) {
          details.push(...parsed.details);
        }
      } else {
        infraError = true;
        const stderrSnippet = (res.stderr || '').trim().slice(0, 300);
        const msg = `Verifier failed to emit valid JSON (${mode}, exit=${res.status})${stderrSnippet ? `: ${stderrSnippet}` : ''}`;
        console.error(`ERROR: ${msg}`);
        total += 1;
        details.push({ name: 'verifier-output', ok: false, message: msg });
      }
    }
  }

  if (Array.isArray(evalCase.checks) && evalCase.checks.length > 0) {
    for (const check of evalCase.checks) {
      const result = evaluateBuiltinCheck(check, workspaceDir);
      total += 1;
      if (result.ok) {
        passed += 1;
      }
      details.push(result);
    }
  }

  if (total === 0) {
    infraError = true;
    total = 1;
    details.push({
      name: 'verifier',
      ok: false,
      message: 'No verifyScript or checks configured',
    });
  }

  return { passed, total, details, infraError };
}

const TARGET_TREATMENT_RATE = 0.9;

function computeVerdict(baseline, treatment) {
  if (treatment.passed > baseline.passed) {
    return 'improved';
  }
  if (treatment.passed < baseline.passed) {
    return 'regressed';
  }
  if (treatment.passed === treatment.total) {
    return 'neutral';
  }
  return 'both-fail';
}

function computeTreatmentRate(treatment) {
  return treatment.total === 0 ? 0 : treatment.passed / treatment.total;
}

function meetsOverallTarget(baselinePassed, baselineTotal, treatmentPassed, treatmentTotal) {
  return (
    treatmentPassed > baselinePassed &&
    treatmentTotal > 0 &&
    treatmentPassed / treatmentTotal > TARGET_TREATMENT_RATE
  );
}

function runInspectMode(repoRoot, selectedSkills) {
  let totalCases = 0;
  for (const skill of selectedSkills) {
    const cases = loadSkillCases(repoRoot, skill);
    if (cases.length === 0) {
      continue;
    }
    console.log(`Skill: ${skill.dirName}`);
    for (const c of cases) {
      totalCases += 1;
      const parts = [];
      if (c.verifyScript) {
        parts.push(c.verifyScript);
      }
      if (Array.isArray(c.checks) && c.checks.length > 0) {
        parts.push(`${c.checks.length} built-in check(s)`);
      }
      console.log(`  - ${c.id}: ${c.prompt}`);
      console.log(`    verifier: ${parts.join(' + ') || 'none'}`);
    }
  }
  console.log(`Listed ${totalCases} eval case(s) across ${selectedSkills.length} skill(s).`);
}

function runAbMode(repoRoot, selectedSkills, opts) {
  if (!opts.runner || opts.runner.trim() === '') {
    console.error('ERROR: --run requires --runner <cmd> or TAILS_EVAL_RUNNER env var');
    process.exit(1);
  }

  const tokens = splitCommand(opts.runner);
  if (tokens.length === 0) {
    console.error('ERROR: Empty --runner command');
    process.exit(1);
  }
  const [bin, ...baseArgs] = tokens;

  const results = [];
  let hasRegression = false;
  let hasInfraError = false;
  let totalBaselinePassed = 0;
  let totalBaselineTotal = 0;
  let totalTreatmentPassed = 0;
  let totalTreatmentTotal = 0;

  for (const skill of selectedSkills) {
    const cases = loadSkillCases(repoRoot, skill);
    for (const evalCase of cases) {
      const baselineDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-eval-baseline-'));
      const treatmentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tails-eval-treatment-'));

      try {
        prepareTreatmentWorkspace(treatmentDir, skill);

        for (const [mode, workspaceDir] of [
          ['baseline', baselineDir],
          ['treatment', treatmentDir],
        ]) {
          const runnerRes = spawnSync(bin, [...baseArgs, evalCase.prompt], {
            cwd: workspaceDir,
            shell: false,
            encoding: 'utf8',
            env: {
              ...process.env,
              TAILS_EVAL_MODE: mode,
              TAILS_EVAL_PROMPT: evalCase.prompt,
            },
          });

          if (runnerRes.error) {
            hasInfraError = true;
            console.error(
              `ERROR: Runner spawn failed (${skill.dirName}/${evalCase.id}, ${mode}): ${runnerRes.error.message}`
            );
          } else if (runnerRes.status !== 0 || runnerRes.signal) {
            const stderrSnippet = (runnerRes.stderr || '').trim().slice(0, 200);
            console.warn(
              `WARN: Runner exited non-zero (${skill.dirName}/${evalCase.id}, ${mode}, status=${runnerRes.status}, signal=${runnerRes.signal || 'none'})${stderrSnippet ? `: ${stderrSnippet}` : ''}`
            );
          }
        }

        const baseline = runDeterministicVerifier(repoRoot, skill, evalCase, baselineDir, 'baseline');
        const treatment = runDeterministicVerifier(repoRoot, skill, evalCase, treatmentDir, 'treatment');
        const verdict = computeVerdict(baseline, treatment);

        totalBaselinePassed += baseline.passed;
        totalBaselineTotal += baseline.total;
        totalTreatmentPassed += treatment.passed;
        totalTreatmentTotal += treatment.total;

        if (baseline.infraError || treatment.infraError) {
          hasInfraError = true;
        }
        if (verdict === 'regressed') {
          hasRegression = true;
        }

        results.push({
          skill: skill.dirName,
          caseId: evalCase.id,
          baseline,
          treatment,
          verdict,
        });
      } finally {
        if (opts.keepTemp) {
          console.log(
            `Kept temp workspaces for ${skill.dirName}/${evalCase.id}: baseline=${baselineDir}, treatment=${treatmentDir}`
          );
        } else {
          fs.rmSync(baselineDir, { recursive: true, force: true });
          fs.rmSync(treatmentDir, { recursive: true, force: true });
        }
      }
    }
  }

  console.log(
    `A/B Eval Summary (target: aggregate treatment > ${TARGET_TREATMENT_RATE * 100}% and > baseline):`
  );
  for (const r of results) {
    const rate = (computeTreatmentRate(r.treatment) * 100).toFixed(1);
    console.log(
      `  [${r.verdict}] ${r.skill}/${r.caseId}: baseline=${r.baseline.passed}/${r.baseline.total}, treatment=${r.treatment.passed}/${r.treatment.total} (${rate}%)`
    );
    const failedTreatment = r.treatment.details.filter((d) => !d.ok);
    for (const d of failedTreatment) {
      console.log(`    treatment fail (${d.name}): ${d.message}`);
    }
  }

  const aggregateBaselineRate = totalBaselineTotal === 0 ? 0 : totalBaselinePassed / totalBaselineTotal;
  const aggregateTreatmentRate = totalTreatmentTotal === 0 ? 0 : totalTreatmentPassed / totalTreatmentTotal;
  const targetMet = meetsOverallTarget(
    totalBaselinePassed,
    totalBaselineTotal,
    totalTreatmentPassed,
    totalTreatmentTotal
  );
  console.log(
    `Aggregate: baseline=${totalBaselinePassed}/${totalBaselineTotal} (${(aggregateBaselineRate * 100).toFixed(1)}%), ` +
      `treatment=${totalTreatmentPassed}/${totalTreatmentTotal} (${(aggregateTreatmentRate * 100).toFixed(1)}%) — ` +
      `${targetMet ? 'TARGET MET' : 'TARGET MISSED'}`
  );
  if (!targetMet) {
    console.error('ERROR: Aggregate target missed (treatment must be > 90% and higher than baseline).');
  }

  process.exit(hasRegression || hasInfraError || !targetMet ? 1 : 0);
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    process.exit(0);
  }

  const repoRoot = process.cwd();
  const discoveryErrors = new Map();
  const skills = discoverSkills(repoRoot, {
    onError: (dirName, err) => {
      discoveryErrors.set(dirName, err);
    },
  });

  if (opts.skill) {
    if (discoveryErrors.has(opts.skill)) {
      console.error(`ERROR: [${opts.skill}] ${discoveryErrors.get(opts.skill).message}`);
      process.exit(1);
    }
    const selected = skills.filter((s) => s.dirName === opts.skill);
    if (selected.length === 0) {
      console.error(`ERROR: Skill "${opts.skill}" not found`);
      process.exit(1);
    }
    if (!opts.run) {
      runInspectMode(repoRoot, selected);
      return;
    }
    runAbMode(repoRoot, selected, opts);
    return;
  }

  if (discoveryErrors.size > 0) {
    for (const [dirName, err] of discoveryErrors.entries()) {
      console.error(`ERROR: [${dirName}] ${err.message}`);
    }
    process.exit(1);
  }

  if (!opts.run) {
    runInspectMode(repoRoot, skills);
    return;
  }

  runAbMode(repoRoot, skills, opts);
}

main();
