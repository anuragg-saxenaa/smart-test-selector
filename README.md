# smart-test-selector

LLM-powered intelligent test suite selector for CI pipelines. Given a git diff, it uses dependency analysis + LLM reasoning to select the minimal relevant test suite — instead of running all tests or using fragile path heuristics.

## How it works

```
git diff | smart-test-selector --test-dir ./tests --lang typescript
→ JSON: { recommended: [...], optional: [...], reason: "..." }
```

1. Parse the diff → extract changed symbols (functions, classes, exports)
2. Build a reverse dependency graph (ts-morph): which files import the changed symbols
3. Ask an LLM (GPT-4o-mini) which test files are relevant, given the graph
4. Output recommended + optional test files with rationale

## Why

Most CI pipelines either run ALL tests (15-45 min per PR) or use path heuristics that miss cross-cutting regressions. A change to `src/utils/format.ts` can break `src/billing/test.ts` without touching anything in `src/billing/`.

## Features

- **Dependency-aware**: uses ts-morph to build a real import graph — not just path matching
- **LLM reasoning**: asks GPT-4o-mini to decide which tests cover the changed behavior
- **Multi-risk awareness**: flags auth/billing/security changes as high-risk requiring broader test scope
- **Dry-run mode**: runs without LLM call, uses heuristics only
- **GitHub Action**: drop-in `uses: anuragg-saxenaa/smart-test-selector@v1` in your workflow
- **Zero config**: works with just `--test-dir` and a diff

## Install

```bash
npm install -g smart-test-selector
# or
npx smart-test-selector --test-dir ./tests ...
```

## CLI

```bash
# From stdin (pipe git diff)
git diff HEAD~1 | smart-test-selector --test-dir ./tests --lang typescript

# From diff file
smart-test-selector --diff /tmp/changes.diff --test-dir ./tests

# Dry run (no LLM call)
smart-test-selector --diff /tmp/changes.diff --test-dir ./tests --dry-run

# Specify model
smart-test-selector --diff /tmp/changes.diff --test-dir ./tests --model gpt-4o
```

**Required:**
- `--test-dir`: path to test directory

**Optional:**
- `--diff`: diff file path (reads from stdin if omitted)
- `--lang`: `typescript` | `javascript` | `python` (default: `typescript`)
- `--api-key`: OpenAI API key (or set `OPENAI_API_KEY`)
- `--model`: LLM model (default: `gpt-4o-mini`)
- `--output`: `json` | `text` (default: `json`)
- `--dry-run`: skip LLM call, use heuristics only

## Output

```json
{
  "recommended": ["tests/auth.test.ts", "tests/api/users.test.ts"],
  "optional": ["tests/e2e/login.spec.ts"],
  "reason": "Changed session.ts imported directly by auth.ts and via middleware chain in api/users.ts. E2E tests optional — change is unit-level.",
  "changedSymbols": [
    { "name": "createSession", "kind": "function", "file": "src/auth/session.ts", "importedBy": ["src/auth/index.ts", "src/api/middleware.ts"] }
  ],
  "depGraphSize": 12
}
```

## GitHub Action

```yaml
- name: Select tests
  id: select-tests
  uses: anuragg-saxenaa/smart-test-selector@v1
  with:
    test_dir: tests
    lang: typescript

- name: Run selected tests
  run: npx vitest run ${{ steps.select-tests.outputs.selected_tests }}
```

## API

```typescript
import { parseDiff, extractChangedSymbols } from "smart-test-selector";

const diff = getGitDiff();
const changedFiles = parseDiff(diff);
const symbols = extractChangedSymbols(changedFiles);
// → ["createSession", "UserService", "formatDate"]
```

## License

MIT
