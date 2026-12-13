# Skill Evals (`evals/`)

How `tails-engine` verifies that its skills are structurally valid, stay isolated from distributed `skills/` packages, and **measurably improve agent output** on real workspace tasks.

## Philosophy & Prior Art

There is no single community standard for evaluating `SKILL.md` skills, and `tails-engine` takes a **zero-trust, deterministic** approach:

- **Zero-trust grading:** AI stdout, self-reports, and LLM judges are never trusted to grade outputs. Every eval case must be scored deterministically against real workspace artifacts via built-in `checks[]` or a `verifyScript`. Fields like `rubric`, `llmJudge`, `aiGrade`, and `selfGrade` are rejected by CI (`npm run validate`).
- **Clean skill distribution:** All eval cases, verifier scripts, and fixtures live under root `evals/`, completely separate from `skills/<name>/`. CI rejects any `evals/`, `tests/`, `__tests__/`, `*.test.*`, or `*.spec.*` inside `skills/`.
- **Isolated A/B comparison:** `scripts/run-evals.mjs` runs each case in two fresh temporary workspaces—`baseline` (empty workspace, no skill) and `treatment` (skill mounted at `.agents/skills/<name>/`)—and compares deterministic pass counts (`improved`, `neutral`, `both-fail`, `regressed`).

## Evaluation Tiers

| Tier | What it checks | Runs | Cost |
|---|---|---|---|
| 1. Structural & Schema | Frontmatter, naming, trigger cues, line budgets (`<= 250` warn, `<= 500` error), no test files in `skills/`, valid `evals/cases/<name>.json`, valid `verifyScript` & `checks[]`, no orphan eval/fixture files, README catalog parity | CI (`npm run validate`, `npm run sync:check`) | Free |
| 2. Behavioral A/B | `baseline` (without skill) vs. `treatment` (with skill) scored by deterministic `verifyScript` / `checks[]` on workspace files | On demand (`scripts/run-evals.mjs --run --runner "<cmd>"`) | Runner tokens |

## Directory Layout

```text
evals/
├── README.md                    # This guide
├── skill-impact.md              # Append-only ledger of skill/description changes rejected on eval evidence
├── cases/
│   └── <skill-name>.json        # Eval cases for <skill-name> (1 file per skill)
└── fixtures/
    └── <skill-name>/            # Verifier scripts, optional runner wrappers, and fixture files
        ├── verify.mjs           # Deterministic verifier
        └── run-agent.mjs        # Optional CLI runner wrapper
```

> [!NOTE]
> `evals/cases/<skill-name>.json` and `evals/fixtures/<skill-name>/` are validated 1-to-1 against `skills/<skill-name>/`. Orphan case files or fixture directories without a matching skill under `skills/` fail `npm run validate`.

## Running Evaluations

### 1. Inspect / Dry-Run (No Agent Invoked)

List configured eval cases and their deterministic verifiers without running any CLI agent:

```bash
# List all skills and cases
npm run eval

# List cases for a single skill
npm run eval -- --skill <skill-name>
```

### 2. Run Isolated A/B Evaluation

Run each case in isolated `baseline` and `treatment` temp directories using any local CLI agent runner (or set `TAILS_EVAL_RUNNER`):

```bash
# Run for a single skill
node scripts/run-evals.mjs --skill <skill-name> --run --runner "<cli-runner>"

# Run for all skills that have eval cases
node scripts/run-evals.mjs --run --runner "<cli-runner>"

# Keep temp baseline/treatment workspaces for manual inspection
node scripts/run-evals.mjs --skill <skill-name> --run --runner "<cli-runner>" --keep-temp
```

Supported CLI flags for `scripts/run-evals.mjs`:

| Flag | Description |
|---|---|
| `--skill <name>` | Run or inspect only the named skill directory under `skills/` |
| `--run` | Execute A/B runs using `--runner` or `TAILS_EVAL_RUNNER` |
| `--dry-run` | Force inspect-only mode (default when `--run` is omitted) |
| `--runner <cmd>` | CLI runner command (tokenized safely with `shell: false`; the eval prompt is appended as the final argument) |
| `--keep-temp` | Preserve temp `baseline` and `treatment` directories after the run |
| `-h`, `--help` | Print CLI usage |

### How the Runner & Workspaces Work

For each case in `evals/cases/<skill-name>.json`:

1. Two temporary directories are created: `tails-eval-baseline-*` and `tails-eval-treatment-*`.
2. In `treatment`, the runner copies the whole `skills/<name>/` directory (SKILL.md, references/, scripts/, templates/, ...) to `.agents/skills/<name>/`.
3. The runner command is executed with `cwd` set to each workspace, `shell: false`, `evalCase.prompt` as the final argument, and environment variables:
   - `TAILS_EVAL_MODE`: `"baseline"` or `"treatment"`
   - `TAILS_EVAL_PROMPT`: the case prompt string
4. Deterministic verifiers (`verifyScript` and/or `checks[]`) inspect the resulting workspace files in both arms and compute a verdict:
   - `improved`: `treatment.passed > baseline.passed`
   - `neutral`: `treatment.passed === baseline.passed` and all checks pass (`passed === total`)
   - `both-fail`: `treatment.passed === baseline.passed` and `passed < total`
   - `regressed`: `treatment.passed < baseline.passed`
5. `scripts/run-evals.mjs` exits `0` only when the aggregate treatment score is **> 90%** and **higher than baseline**, and no case is `regressed` (exit `1` otherwise). Per-case verdicts remain `improved`, `neutral`, `both-fail`, or `regressed`.

> Some skills ship an optional runner wrapper (e.g. `run-agent.mjs`) that injects the mounted skill into the agent's context. Pass it via `--runner "node $PWD/evals/fixtures/<skill>/run-agent.mjs"`.

## Eval Case Format (`evals/cases/<skill-name>.json`)

One JSON file per skill: `evals/cases/<skill-name>.json`.

```json
{
  "skill_name": "<skill-name>",
  "cases": [
    {
      "id": "release-notes-structure",
      "prompt": "Create RELEASE_NOTES.md in the current workspace documenting the v0.1.0 initial release with summary, changes, and verification details.",
      "verifyScript": "verify.mjs",
      "checks": [
        {
          "type": "fileExists",
          "path": "RELEASE_NOTES.md"
        },
        {
          "type": "fileNonEmpty",
          "path": "RELEASE_NOTES.md"
        },
        {
          "type": "fileContains",
          "path": "RELEASE_NOTES.md",
          "pattern": "v0.1.0"
        },
        {
          "type": "fileMatches",
          "path": "RELEASE_NOTES.md",
          "pattern": "^##\\s+Summary\\b",
          "flags": "m"
        }
      ]
    }
  ]
}
```

### Top-Level Fields

| Field | Required | Description |
|---|---|---|
| `skill_name` | Optional (recommended) | Must match `<skill-name>` (the directory name under `skills/`) if present |
| `cases` | Yes | Non-empty array of eval case objects |

### Case Object Fields

Every case must have a unique `id`, a non-empty `prompt`, and **at least one** of `verifyScript` or `checks`.

| Field | Required | Description |
|---|---|---|
| `id` | Yes | Unique non-empty string identifier for the case |
| `prompt` | Yes | Realistic user prompt passed to the runner |
| `verifyScript` | Conditional | Relative path inside `evals/fixtures/<skill-name>/` to a Node.js verifier script |
| `checks` | Conditional | Non-empty array of built-in deterministic file checks |

### Built-in `checks[]` Types

Each entry in `checks[]` is an object with `type`, `path` (relative to workspace root; path traversal outside workspace is rejected), and optional `pattern` / `flags`:

| `type` | Required Fields | Pass Condition |
|---|---|---|
| `fileExists` | `path` | Regular file exists at `path` |
| `fileNonEmpty` | `path` | Regular file exists and `content.trim().length > 0` |
| `fileContains` | `path`, `pattern` | Regular file exists and `content.includes(pattern)` |
| `fileMatches` | `path`, `pattern` (optional `flags`) | Regular file exists and `new RegExp(pattern, flags \|\| '').test(content)` |

### Disallowed AI Self-Grading Fields

To enforce zero-trust verification, `npm run validate` fails if any case or check object contains:
`rubric`, `llmJudge`, `llm_judge`, `aiGrade`, `ai_grade`, `selfGrade`, `self_grade`, `judgePrompt`, `judge_prompt`, `graderPrompt`, `grader_prompt`, `modelGrader`, `model_grader`.

## Writing a `verifyScript`

When built-in `checks[]` are not expressive enough (e.g., validating JSON schemas, running project tests, or checking structural invariants), place a Node.js ESM script under `evals/fixtures/<skill-name>/` (for example `verify.mjs`).

### CLI & Output Contract

`scripts/run-evals.mjs` invokes your script via:

```bash
node evals/fixtures/<skill-name>/<verifyScript> --workspace <workspaceDir> --case <caseId>
```

Your script must:
1. Read `--workspace <dir>` and `--case <id>` from `process.argv`.
2. Inspect files **only** inside `<workspaceDir>`.
3. Print a single JSON object to **stdout**:
   ```json
   {
     "caseId": "release-notes-structure",
     "passed": 5,
     "total": 5,
     "details": [
       { "name": "file-exists", "ok": true, "message": "RELEASE_NOTES.md exists" }
     ]
   }
   ```
4. Exit `0` when `passed === total`, or non-zero otherwise. (Note: `run-evals.mjs` parses the JSON `passed`/`total` counts for A/B scoring; failing to emit valid JSON with numeric `passed` and `total` is treated as an infrastructure error.)


## Step-by-Step: Creating a New Eval

When adding a new skill `skills/<name>/` (or adding cases to an existing skill):

1. **Create the case file** at `evals/cases/<name>.json`:
   - Set `"skill_name": "<name>"`.
   - Add one or more cases in `"cases"` with realistic prompts (avoid copying wording verbatim from `SKILL.md`).
2. **Choose deterministic verification**:
   - Use built-in `checks[]` for straightforward file presence/content assertions, **or**
   - Create `evals/fixtures/<name>/verify.mjs` following the JSON contract above and reference `"verifyScript": "verify.mjs"` in the case.
3. **Validate structure & schema**:
   ```bash
   npm run validate
   ```
   Confirm `0` errors (checks JSON syntax, `skill_name` match, non-empty `cases`, unique `id`s, `verifyScript` existence, regex validity in `fileMatches`, and absence of disallowed AI-grading fields).
4. **Inspect the registered cases**:
   ```bash
   npm run eval -- --skill <name>
   ```
5. **Run A/B verification** against your target CLI runner:
   ```bash
   node scripts/run-evals.mjs --skill <name> --run --runner "<cli-runner>"
   ```
   The run is only green when aggregate treatment is > 90% and beats baseline. A `neutral` case is allowed individually, but the suite as a whole must prove the skill adds value.
6. **Record rejected experiments** in [skill-impact.md](./skill-impact.md) if a proposed skill or description change is rejected based on eval results, so future contributors avoid repeating failed approaches.
