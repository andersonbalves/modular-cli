# Design

## Context

- `scripts/evidence.ts` (copied into each project) classifies files as twin, grouped, exempt or missing; only `.test.ts(x)` of the same stem is a twin. `evidence.config.ts` holds `enforced`, `groups`, `exempt`, `baseline`.
- Enforced today: `engine/domain/install`, `engine/domain/policy`, `engine/application/addons`.
- Current report: api 34 grouped + 2 missing, core 55 + 16, examples 5 grouped.
- Vitest globs match `*.test.ts`, so every suffix keeps running.

## Goals / Non-Goals

**Goals:** a predictable twin per behavioral file; test type visible in the name; enforcement over every `src/`.

**Non-Goals:** see proposal.

## Decisions

### 1. ADR 0015 supersedes part of ADR 0012

Only the classification of evidence changes. Traceability, incremental enforcement, replay and mutation stay, so ADR 0012 is marked "partially superseded". Alternative: rewrite 0012. Rejected: loses the record of why grouping was chosen.

### 2. `groups` is removed, `baseline` carries the debt

The classification becomes twin, exempt or missing. When grouping is removed, every newly missing file enters `baseline`, so scopes can be enforced at once for new behavior while the debt is paid down. A stale entry is already reported. The work is complete when `baseline` is empty.

### 3. Exemptions

Only barrels, declaration-only files (by analysis) and entry points or fixtures with a written reason. "Covered elsewhere" is not a valid reason.

### 4. Naming of typed tests

`<name>` is the source stem (`login.flow.int.test.ts`); a suite over several files is named after its scenario and uses a typed suffix. `.flow.test` and `.state.test` are ordinary twins of `*.flow.ts` and `*.state.ts`. `.gate.test` marks tests of the project's own guardrails, including those in `test/gates/`.

### 5. What a unit twin contains

It exercises the file's own exports with its collaborators replaced at ports. For I/O adapters this means fakes or mocks; real file system or registry assertions stay in `.int.test`. Accepted trade-off of the chosen rule.

### 6. Check pipeline

```mermaid
flowchart TD
  A[E: list sources and tests] --> B[P: parse, detect behavior and fast-check imports]
  B --> C[P: classify twin, exempt, missing and name violations]
  C --> D{D: blocking in an enforced scope?}
  D -- no --> E[E: print report, exit 0]
  D -- yes --> F[F: print findings, exit 1]
```

`classify` and the name rule are pure; file reading is the shell. Failure mapping: `evidence-missing` / `test-naming` -> no `CliError` (developer tool) -> exit 1 -> `error <code>: <path>`; no `--json` form. Lazy loading, public contracts and dependency rules are unaffected. No Flow-First FCIS exception: core tests stay mock-free because the core has no effects.

### 7. Test strategy

Gate tests with staged fixtures cover every scenario of REQ-GATE-13 and 18. Each new twin is written against the current behavior and checked by breaking the rule once, so it can fail. Property tests move to `.pbt.test` without changing their seeds or assertions. No Gherkin (no user-visible behavior).

## Risks / Trade-offs

- [Twins written only to satisfy the gate, asserting nothing] -> the task definition requires an observed failure; review by folder.
- [Mock-heavy adapter tests break on refactors] -> assert on port calls and results, not on internal calls.
- [Coverage or run time grows] -> record duration before and after.
- [Large diff] -> one commit and, preferably, one PR per scope.
