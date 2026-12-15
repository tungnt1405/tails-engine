# tails-engine

Standalone AI agent skills repository compatible with `skills.sh`, featuring automated `README.md` catalog syncing, deterministic CI validation, and local zero-trust A/B evaluations.

## Quick Install

List available skills:

```bash
npx skills add tungnt1405/tails-engine --list
```

Install a specific skill:

```bash
npx skills add tungnt1405/tails-engine --skill <name>
```

## Available Skills

<!-- SKILLS_TABLE:START -->
| Skill | Description | Install |
| --- | --- | --- |
| `tester-spec` | Use when cần thiết kế QA test case từ SRS, BA spec, Figma hoặc API contract, và xuất file test case hoặc Postman Collection/Environment | `npx skills add tungnt1405/tails-engine --skill tester-spec` |
<!-- SKILLS_TABLE:END -->

## Local Development & Verification

Requires Node.js `>=20.0.0` (zero external npm dependencies).

- Validate all `SKILL.md` frontmatter, context budgets, and `evals/cases.json`:
  ```bash
  npm run validate
  ```
- Sync the `README.md` skills catalog table:
  ```bash
  npm run sync
  ```
- Check if `README.md` catalog is up to date (used in CI):
  ```bash
  npm run sync:check
  ```
- Run the zero-dependency `node:test` suite:
  ```bash
  npm test
  ```
- Check, audit, or bump repository version (no auto-commit/tag):
  ```bash
  npm run version:check
  npm run version:audit
  npm run version:bump -- <patch|minor|major|X.Y.Z> [--dry-run]
  ```
- Inspect or run local zero-trust A/B evaluations:
  ```bash
  npm run eval -- --skill <skill-name>
  node scripts/run-evals.mjs --skill <skill-name> --run --runner "<your-cli-runner>"
  ```
