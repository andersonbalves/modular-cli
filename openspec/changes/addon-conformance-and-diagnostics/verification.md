# Verification record (tasks 5.1 and 5.2)

Run on 2026-12-16, branch `feat/addon-conformance-and-diagnostics`, `linux-x64` (WSL2, 4 CPUs),
Node 26.15.0, pnpm 12.18.0, Task 3.55.0, OpenSpec 2.4.1. Local Compose services up: Verdaccio
(`http://localhost:48873`), mock IdP, Devin stub and OpenTelemetry collectors. They are the
disposable development services and were not reset, because a registry reset drops the matrix pins.

## Gates (5.1)

| Command | Result |
| :--- | :--- |
| `task api:check` | exit 0: 41 test files, 369 tests |
| `task core:check` | exit 0: 141 test files passed, 3 skipped; 1072 tests passed, 10 skipped; lines 91.43% |
| `task examples:check` | exit 0: 18 test files, 111 tests; lines 100% |
| `task trace` | exit 0: 171 active requirements, 162 with evidence, 0 blocking |
| `task verify:isolation` | exit 0: `api`, `core` and `addons-examples` ok |
| `openspec validate addon-conformance-and-diagnostics --strict` | `Change 'addon-conformance-and-diagnostics' is valid` |

The requirements of this change are not in `openspec/specs` until it is archived, so `task trace`
does not list `REQ-DIAG-*`, `REQ-TKIT-08` or `REQ-TKIT-09` yet.

## Paired acceptance (5.2)

`node bench/suite.ts parity` in `app/core`, in batches of four feature files (the machine was short
of memory), one worker: **114 cases in Cucumber and 114 in the Rust executor, `parity: ok` in every
batch**, 30 feature files. Because `cucumber.mjs` adds its own `paths` to the command line, it was
emptied for the batched runs and restored afterwards.

The diagnostics feature (`diagnostico.feature`, 8 cases) is among them: absent and damaged homes
left unchanged, redacted registry, an addon named `doctor`, partial catalog, exit 4 for unknown and
disabled commands.

## External consumer matrix (5.2)

`task release:dev` and `task examples:publish-dev` (local registry only), then
`pnpm run contract-smoke` in `app/api`: exit 0, `contract-smoke: ok (compatibility matrix passed)`.

| Direction | Host | Addon (`addon-skills`) | Result |
| :--- | :--- | :--- | :--- |
| current host, previous addon | `0.1.0-dev.20261217T004901564Z` | `0.1.0-dev.20261216T232911999Z` | passed |
| previous host, current addon | `0.1.0-dev.20261216T003443569Z` | `0.1.0-dev.20261217T005123064Z` | passed |

SDK and TUI components: `0.1.0-dev.20261216T232424903Z`. Integrities are pinned in
`app/api/test/contract-smoke/matrix.json`, which also lists the unsupported earlier addons.

## Environment notes

- Under load (swap full), two `InstallProgressView` tests (`addon-manager`, untouched here) failed
  twice and passed alone and on the next full run.
- Under the same load, some example gate tests passed their 5 s default once; the later
  `task examples:check` run passed with no override.

## Fixes after `openspec verify` (2026-12-16)

Journal validation shared with recovery, global and scoped npm registries in `self doctor`, a process
test for the fatal read and a parity test for the three read-only query rules.

| Command | Result |
| :--- | :--- |
| `task core:check` | exit 0: 142 test files passed, 3 skipped; 1083 tests passed, 10 skipped; lines 91.45% |
| `node bench/suite.ts parity --workers 1 --tags "@REQ-DIAG-01 or @REQ-DIAG-02"` | 8 cases in each executor, `parity: ok` |
| `openspec validate addon-conformance-and-diagnostics --strict` | valid |
