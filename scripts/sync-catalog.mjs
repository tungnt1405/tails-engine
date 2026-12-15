import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { discoverSkills } from './lib/skills.mjs';

const START_MARKER = '<!-- SKILLS_TABLE:START -->';
const END_MARKER = '<!-- SKILLS_TABLE:END -->';

function printUsage() {
  console.log('Usage: node scripts/sync-catalog.mjs [--check] [--help]');
}

function parseArgs(argv) {
  let checkMode = false;
  let help = false;

  for (const arg of argv) {
    if (arg === '--check') {
      checkMode = true;
    } else if (arg === '-h' || arg === '--help') {
      help = true;
    } else {
      console.error(`ERROR: Unknown argument "${arg}"`);
      printUsage();
      process.exit(1);
    }
  }

  return { checkMode, help };
}

function escapeMarkdownCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function buildSkillsTable(skills) {
  const header = [
    '| Skill | Description | Install |',
    '| --- | --- | --- |',
  ];

  const rows = skills.map((skill) => {
    const name = skill.frontmatter.name || skill.dirName;
    const description = escapeMarkdownCell(skill.frontmatter.description || '');
    const installCmd = `\`npx skills add tungnt1405/tails-engine --skill ${name}\``;
    return `| \`${name}\` | ${description} | ${installCmd} |`;
  });

  return [...header, ...rows].join('\n');
}

function main() {
  const { checkMode, help } = parseArgs(process.argv.slice(2));
  if (help) {
    printUsage();
    process.exit(0);
  }

  const repoRoot = process.cwd();
  const readmePath = path.join(repoRoot, 'README.md');

  if (!fs.existsSync(readmePath)) {
    console.error('ERROR: README.md not found');
    process.exit(1);
  }

  const readmeContent = fs.readFileSync(readmePath, 'utf8');
  const startIdx = readmeContent.indexOf(START_MARKER);
  const endIdx = readmeContent.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    console.error(
      `ERROR: README.md must contain valid ${START_MARKER} and ${END_MARKER} markers`
    );
    process.exit(1);
  }

  const discoveryErrors = [];
  const skills = discoverSkills(repoRoot, {
    onError: (dirName, err) => {
      discoveryErrors.push(`[${dirName}] ${err.message}`);
    },
  });

  if (discoveryErrors.length > 0) {
    for (const msg of discoveryErrors) {
      console.error(`ERROR: ${msg}`);
    }
    process.exit(1);
  }

  const table = buildSkillsTable(skills);
  const before = readmeContent.slice(0, startIdx + START_MARKER.length);
  const after = readmeContent.slice(endIdx);
  const updatedContent = `${before}\n${table}\n${after}`;

  if (checkMode) {
    if (readmeContent !== updatedContent) {
      console.error('README.md catalog is out of sync. Run: npm run sync');
      process.exit(1);
    }
    console.log(`README.md catalog is in sync (${skills.length} skill(s)).`);
    process.exit(0);
  }

  if (readmeContent !== updatedContent) {
    fs.writeFileSync(readmePath, updatedContent, 'utf8');
    console.log(`Updated README.md catalog with ${skills.length} skill(s).`);
  } else {
    console.log(`README.md catalog already up to date (${skills.length} skill(s)).`);
  }
}

main();
