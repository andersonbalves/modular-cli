# Verification record (task 9.1)

Run on 2026-12-11, branch `feat/engine-host`, Node 26, pnpm 12, Verdaccio up at `http://localhost:48873`.

| Command | Result |
| :--- | :--- |
| `task check` (repository root: `api:check`, `core:check`, `examples:check`) | exit 0 |
| `pnpm run check` in `app/core` (`format:check`, `lint`, `typecheck`, `boundaries`, `check-project-refs`, `test:coverage`) | all green: 46 test files, 492 tests; `boundaries: ok (132 modules)` |
| Coverage in `app/core` (thresholds: 90 lines overall, 95 for `domain/`) | statements 93.05%, branches 92.26%, functions 91.55%, lines 93.31%; no threshold failure |
| `pnpm --filter modular-cli-acceptance run test` in `app/core` (after `pnpm run build`) | 49 scenarios, 328 steps, all passed |
| `openspec validate engine-host --strict` | `Change 'engine-host' is valid` |

Included in `pnpm run check`: the module-load gate (`packages/cli/test/module-load.gate.test.ts`, 20 installed addons, warm cache), the process-level tests (`packages/cli/test/bin.integration.test.ts`, SIGINT) and the `layer-tui-lazy` boundary rule. The vitest global setup runs `pnpm run build` first because those tests execute the built binary.

`bin.ts`, `run-process.ts`, `wire.ts` and `tui/launch-tui.tsx` are exercised only by child-process tests, so the in-process coverage report shows them at 0%.

## Contract gaps found and handled host-side

1. `ConfigField` in `@modular-cli/sdk` has no `secret` flag and `validateManifest` strips unknown keys. The host reads `secret: true` from the raw imported manifest (`secretFlagsOf`) and keeps it in the manifest cache. Follow-up: add `secret` to the SDK in a later change.
2. `AddonContext` has no abort signal, while REQ-CMD-09 needs addons to honor cancellation. The host attaches a run-time `signal: AbortSignal` to the context (`HostContext`), aborts it on the first `SIGINT`, waits for the command to settle and reports `CANCELLED/OPERATION_CANCELLED` (exit 130) if the signal was aborted; the second `SIGINT` exits at once. Follow-up: add `signal` to the public SDK.
