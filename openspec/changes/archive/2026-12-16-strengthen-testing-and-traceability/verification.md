# Verification

Recorded on 2026-12-16 at `ea6dae2`, linux-x64 (WSL2). Node 26.15.0, pnpm 12.18.0, Vitest 5.1.2, fast-check 4.11.0, oxc-parser 0.162.0, cargo 1.100.1, OpenSpec 2.4.1.

## Integration checks

| Command | Result | Cost |
| --- | --- | --- |
| `task check` | exit 0. api 331 tests; core 1023 passed, 10 skipped; addons-examples 105; traceability 167 active IDs, 158 with evidence, 0 blocking | 81 s |
| `task verify:isolation` | exit 0 for api, core and addons-examples | 91 s |
| `openspec validate strengthen-testing-and-traceability --strict` | valid | — |
| `task core:acceptance:parity -- --workers 4` | 106 Cucumber and 106 Rust cases, `parity: ok` | 341 s |
| `vitest run packages/engine/test/model/replay` (app/core) | 3 passed: recorded seed, path and replay path reproduce both planted failures on the first run | 2.8 s |

## Gate cost (new checks only)

| Check | Cost |
| --- | --- |
| `scripts/evidence.ts` (api / core / examples) | 0.21 s / 0.36 s / 0.11 s |
| `scripts/traceability.ts` | 0.37 s |
| Model and replay tests | 3.9 s |

## Mutation cost (on demand, not a gate)

| Target | Outcome | Cost |
| --- | --- | --- |
| `decide-consent.ts` | 16 killed, 1 survived | 8.9 s |
| `pick-version.ts` | 32 killed, 14 survived, 3 uncovered | 23.5 s |

Survivor decisions: `app/core/docs/mutation-pilot.md`.

## Pre-existing failures fixed on the way

Both already failed on `main`: the `app/core` format check (two recorded benchmark JSON files) and `verify:isolation` (a flow README link to a repository-root ADR).

## Follow-up from `/openspec-verify-change`

A broken link in an engine flow table did not block when its target was outside the engine: `stale-link` was scoped by the target. Fixed in `86560be`, with a test that failed before the change. `task check` and `openspec validate --strict` passed again afterwards (`task verify:isolation`, acceptance parity and the mutation pilot were not rerun).
