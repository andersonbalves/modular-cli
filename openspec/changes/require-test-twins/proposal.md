# Proposal

## Why

Test evidence may today be a suite that only imports a file (ADR 0012, "grouped"), so it is not clear from the tree what protects each file, and unit, integration and property tests share one suffix. The project wants one unit test beside every file with behavior, and the test type readable from its name.

## What Changes

- **BREAKING** (developer workflow): every source file with behavior under `packages/*/src` needs `<name>.test.ts(x)` beside it; grouped mappings no longer count.
- Test suffixes: `.test` (unit twin), `.int.test`, `.pbt.test`, `.contract.test`, `.gate.test`. `.integration.test`, `.registry.test` and `.spec.test` are not used.
- `fast-check` properties move to `.pbt.test` files (45 `.test.ts` files use it today).
- Existing grouped suites keep their content and take the suffix of their type.
- About 112 files get a new twin (those reported `grouped` or `missing` today).
- Enforcement is turned on scope by scope until it covers every `src/`.
- New ADR 0015, superseding the evidence classification part of ADR 0012.

## Non-goals

- Twins for `scripts/`, `bench/`, `experimental/` and acceptance steps.
- Changing coverage thresholds, mutation pilot or requirement traceability rules.
- Changing product behavior.

## Capabilities

### New Capabilities

### Modified Capabilities
- `quality-gates`: REQ-GATE-13 requires a unit twin instead of accepting grouped coverage; REQ-GATE-18 adds the test filename rule.

## Impact

- Projects: `app/api`, `app/core`, `app/addons-examples` (tests, `scripts/evidence.ts` copies, `evidence.config.ts`, gate tests).
- Docs: ADR 0015, ADR 0012 status, `AGENTS.md`, traceability links.
- Public contracts: unchanged.
- Depends on `organize-flow-and-adapter-layout` (file paths).
- Risk level: rules. Main cost is volume and test run time.
