# Tasks

Prerequisite: `organize-flow-and-adapter-layout` is archived and merged.

Every twin task follows the same definition of done: the test is beside its source, exercises the file's exports, was seen failing once, and the file leaves `baseline`.

## 1. Rule and gate (REQ-GATE-13, REQ-GATE-18)

- [x] 1.1 Write ADR 0015 and mark ADR 0012 partially superseded; verify both cross-reference
- [x] 1.2 Write failing tests in `app/core/test/gates/evidence.test.ts` (grouped is not a twin, retired suffix, plain test without source, `fast-check` outside `.pbt.test`), then change `scripts/evidence.ts`; verify they pass
- [x] 1.3 Copy the script to `app/api` and `app/addons-examples`, remove `groups` from the three configs and fill `baseline`; verify `pnpm run evidence` exits 0 in each
- [x] 1.4 Document the suffixes in the root and package `AGENTS.md`; verify the five suffixes are listed

## 2. Renames and splits (REQ-GATE-18)

- [x] 2.1 Rename grouped, `.integration`, `.registry` and `test/gates` suites to their typed suffix with `git mv`, fixing traceability links; verify the same test count runs
- [x] 2.2 Move `fast-check` properties into `.pbt.test` files, project by project (api, core, addons-examples); verify the test count is unchanged and seeds still replay
- [x] 2.3 Enable the naming findings as blocking in the three projects; verify `pnpm run evidence` passes

## 3. api twins (REQ-GATE-13)

- [x] 3.1 `sdk`: write the missing twins, starting with `testing/instrument-loaders` and `testing/json-equality`; enforce `packages/sdk/src/`; verify evidence passes with no sdk baseline
- [x] 3.2 `tui-components`: write the twins (domain first, then tui); enforce `packages/tui-components/src/`; verify the same

## 4. core twins (REQ-GATE-13)

- [x] 4.1 `engine/domain`: write the twins (diagnostics, home, discovery, others); enforce `engine/src/domain/`
- [x] 4.2 `engine/application`: write the twins per domain folder; enforce `engine/src/application/`
- [x] 4.3 `engine/adapters`, `bootstrap` and root files: write the twins; enforce `engine/src/`
- [x] 4.4 `module-api` and `modules/*`: write the twins; enforce their `src/`
- [x] 4.5 `cli`: write the twins, including the five files missing today; enforce `packages/cli/src/`

## 5. addons-examples twins (REQ-GATE-13)

- [x] 5.1 Write the twins and enforce `packages/`; verify evidence passes

## 6. Gates

- [x] 6.1 Verify every `baseline` is empty, run `pnpm run check` in the three projects and the acceptance suite; record commands, results and test duration

### 6.1 record (2026-12-17)

`baseline` is empty and `enforced` is `["packages/"]` in the three `evidence.config.ts`.

| Command | Result | Evidence | Tests | `pnpm run test` before → after |
| :--- | :--- | :--- | :--- | :--- |
| `cd app/api && pnpm run check` | exit 0, 29 s | 48 twin, 11 exempt, 0 missing | 511 passed | 369 tests, 19 s → 511 tests, 24 s |
| `cd app/core && pnpm run check` | exit 0, 64 s | 164 twin, 19 exempt, 0 missing | 1417 passed, 10 skipped | 1170 passed, 48 s → 1417 passed, 51 s |
| `cd app/addons-examples && pnpm run check` | exit 0, 21 s | 12 twin, 0 exempt, 0 missing | 125 passed | 111 tests, 20 s → 125 tests, 19 s |
| `cd app/core && pnpm run build && pnpm --filter modular-cli-acceptance run test` | exit 0, 297 s | — | 114 scenarios, 883 steps passed | not measured before |

`openspec validate require-test-twins --strict` passes; `node scripts/traceability.ts` reports 0 blocking.

Verification follow-up (2026-12-17): `app/api` enforces `["packages/"]`; the naming rule reaches every directory and dynamic imports, re-exports and `@fast-check/*`; handler twins import their own file. `pnpm run check` exit 0 in the three projects: api 516, core 1439 (10 skipped), addons-examples 130 tests. The acceptance suite was not run again.
