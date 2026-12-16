# Verification

Date: 2026-12-16. Platform: linux-x64. Node.js 26.15.0, pnpm 12.18.0, TypeScript 7.0.2, Vitest 5.1.2, OpenSpec 2.4.1.

| Command (from `app/core` unless noted) | Result |
| --- | --- |
| `pnpm run check` | passed: 117 test files (2 skipped), 941 tests (9 skipped), line coverage 91.26% |
| `pnpm run build` | passed; a build from empty `dist` directories ships no tests, fixtures or steps |
| `pnpm --filter modular-cli-acceptance run test` | passed: 106 scenarios, 809 steps |
| `openspec validate harden-runtime-and-test-infrastructure --strict` (root) | valid |
| `prek run typecheck --all-files` | passed |

Services: the local Verdaccio, mock IdP, Devin stub and collectors from `server/compose.yaml`.

## Concurrency and cancellation

- `@REQ-INST-12` two concurrent installs: one exits 0, the other exits 5 with `OPERATION_IN_PROGRESS`.
- `@REQ-INST-14` SIGINT while the tarball downloads (new scenario): exit 130, `OPERATION_CANCELLED`, active generation unchanged, no `.tmp` generation left, and the next install succeeds.

## Limits

- Scenarios that use a globally installed CLI run the `@modular-cli/cli@dev` already in the local registry, which predates this change; no new release was published.
- SIGINT during the commit itself has no acceptance scenario.
