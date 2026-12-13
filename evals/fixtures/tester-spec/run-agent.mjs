import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// A/B runner for run-evals.mjs. The eval prompt is appended as the final
// argument. In treatment mode the mounted skill is injected as extra system
// context; baseline receives the prompt only.
const prompt = process.argv.slice(2).join(' ');
const mode = process.env.TAILS_EVAL_MODE || 'baseline';
const claudeArgs = ['-p', '--dangerously-skip-permissions'];

if (process.env.TAILS_EVAL_MODEL) {
  claudeArgs.push('--model', process.env.TAILS_EVAL_MODEL);
}

if (mode === 'treatment') {
  const skillDir = path.resolve(process.cwd(), '.agents', 'skills', 'tester-spec');
  const skillPath = path.join(skillDir, 'SKILL.md');
  if (fs.existsSync(skillPath)) {
    const skill = fs.readFileSync(skillPath, 'utf8');
    const extra = [
      `You have the following installed skill. Its base directory is: ${skillDir}`,
      'Resolve every references/, scripts/ and templates/ path relative to that base directory.',
      '',
      skill,
    ].join('\n');
    claudeArgs.push('--append-system-prompt', extra);
  }
}

claudeArgs.push(prompt);

const result = spawnSync('claude', claudeArgs, {
  stdio: 'inherit',
  cwd: process.cwd(),
  env: process.env,
});

process.exit(typeof result.status === 'number' ? result.status : 1);
