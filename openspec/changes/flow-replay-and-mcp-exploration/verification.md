# Verification record (tasks 3.1 and 3.2)

Run on 2026-12-16, branch `feat/flow-replay-and-mcp-exploration`, `linux-x64` (WSL2, 4 CPUs),
Node 26.15.0, pnpm 12.18.0, Task 3.55.0, OpenSpec 2.4.1, Cargo 1.100.1, MCP SDK 2.5.0. Local
Compose services up: Verdaccio, mock IdP, Devin stub and OpenTelemetry collectors.

## Gates (3.1)

| Command | Result |
| :--- | :--- |
| `pnpm run check` (`app/core`) | exit 0: 149 test files passed, 3 skipped; 1166 tests passed, 10 skipped |
| `pnpm run build` (`app/core`) | exit 0 |
| `task verify:isolation` | exit 0: `api` (369 tests), `core` (1166) and `addons-examples` (111) ok |
| `task trace` | exit 0: 175 active requirements, 166 with evidence, 0 blocking |
| `openspec validate flow-replay-and-mcp-exploration --strict` | `Change 'flow-replay-and-mcp-exploration' is valid` |

`REQ-REPLAY-*` and `REQ-MCP-*` are not in `openspec/specs` until the change is archived, so
`task trace` does not list them yet.

### Timing-sensitive tests

Earlier `check` runs on this branch failed intermittently, each time on different tests with fixed
delays or subprocess timeouts: `InstallProgressView.test.tsx` (40 ms ticks), `lock-file.test.ts`,
`manifest-inspector.test.ts` and the boundary and coverage gates. `test:coverage` on `origin/main`
passed 3 of 3 runs; on the branch, before the reboot, 2 of 4. The recorded `check` above passed on
its first run. The tests were not changed, and whether the added suites raise the failure rate under
load was not established.

## Isolated suites and acceptance (3.2)

| Command | Result |
| :--- | :--- |
| `pnpm exec vitest run --project experimental` | 7 files, 81 tests passed |
| `pnpm --filter modular-cli-experimental run acceptance` | 13 scenarios, 83 steps passed |
| `pnpm --filter modular-cli-acceptance run test` | 114 scenarios, 883 steps passed |
| `task core:acceptance:rust` | 114 scenarios passed, 0 failed |

## Nothing experimental ships (3.2)

`pnpm pack` of `cli`, `engine`, `module-api` and the four modules: no tarball holds a file under
`experimental/`, `replay/` or `mcp/`, and none mentions `modelcontextprotocol` or `experimental/`.
`experimental/shipped.test.ts` and the `REQ-MCP-01` module-load gate keep this checked.

## Added scope against the plan

The installation flow reached the lock, journal and staging adapters directly. Running it over
memory ports needed a production change: the required `LifecycleStorePort`, built by the engine's
composition root and covered by `composition-lazy-adapters`.

## Re-run after the verification fixes

Same day and environment. `pnpm run build` and `openspec validate flow-replay-and-mcp-exploration
--strict` passed, and the experimental acceptance suite passed with 14 scenarios and 90 steps (the
new one compares `self_describe` with `self describe self doctor --json`).

`pnpm run check` failed twice with timing-sensitive tests, a different set each time: 2 tests in
`test/gates/coverage.test.ts`, then 3 in `InstallProgressView.test.tsx` and
`fetch-instrumentation.test.ts` (load average 25 on 4 CPUs). Those three files passed alone (21
tests), and the third full run exited 0: 149 files passed, 3 skipped; 1166 tests passed, 10 skipped.
The acceptance runners of `app/core/acceptance` were not run again.
