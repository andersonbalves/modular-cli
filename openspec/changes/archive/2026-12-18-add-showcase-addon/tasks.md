# Tasks

Prerequisite: `add-visual-foundation` is implemented and its api packages are published (`task dev:sync-api`). All work is in `app/addons-examples` except 5.1. Test first (Red -> Green -> Refactor), pure code before shell. Requirement IDs in brackets.

## 1. Package and catalog

- [x] 1.1 Create `packages/showcase` (`@modular-cli/addon-showcase`, same layout, tsconfig and dev dependencies as `skills`) and register it in the workspace, `evidence.config.ts` and the publishing script [REQ-SHOW-01, REQ-SHOW-09]. Failing test first: `manifests.gate.test.ts` lists the new package; verify `pnpm install` and `pnpm run build`.
- [x] 1.2 Write the pure `catalog` module (entries for every `tui-components` component, every block kind and every `ui` method, with summaries and props in PT-BR) [REQ-SHOW-03]. Failing test first: `catalog.test.ts` (unique ids, every entry has summary and where-to-see); verify.
- [x] 1.3 Write the completeness guard: classify every `tui-components` export as shown, foundation or excluded with a reason; compare `BLOCK_KINDS` and the `UiPort` methods [REQ-SHOW-03]. Failing tests first: `completeness.contract.test.ts` with fixtures for a new export, a stale exclusion and a new block kind; verify it fails on each and passes on the tree.
- [x] 1.4 Write the manifest with the six commands, `showcase gallery` view-only and the others headless [REQ-SHOW-01, REQ-SHOW-02]. Failing tests first: `index.test.ts` and `conformance.contract.test.tsx` (`verifyAddon` passes); verify.

## 2. Headless demonstrations

- [x] 2.1 Implement `showcase catalog` (table block plus `data`) and `showcase blocks [--kind]` with fixed samples for each kind [REQ-SHOW-02, REQ-SHOW-07, REQ-SHOW-08]. Failing tests first: `showcase.handlers.test.ts` for each kind, the unknown-kind failure with the valid kinds, and equal output on two runs; verify.
- [x] 2.2 Implement `showcase progress` and `showcase spinner` with `--steps`, `--delay`, `--fail` through the fake `ui` [REQ-SHOW-07]. Failing tests first: recorded `ui` events for success, failure and `--delay 0`; verify.
- [x] 2.3 Implement `showcase errors --category` for every category with message and hint [REQ-SHOW-07]. Failing test first: a table-driven test of category, code and exit code; verify the unknown category failure.

## 3. Gallery

- [x] 3.1 Write the pure gallery state and reducer (selection, focus, theme, color, width, help) [REQ-SHOW-04, REQ-SHOW-05]. Failing tests first: `gallery.state.test.ts` and `gallery.state.pbt.test.ts` (selection in bounds; controls never change while focus is in the preview; esc semantics); verify.
- [x] 3.2 Write one demo per `component` entry in `src/tui/demos` with fixed sample data, each with its twin test, covering layout, data display, inputs and the animated components [REQ-SHOW-06, REQ-SHOW-08]. Failing tests first: each demo renders with `ink-testing-library` and, for interactive ones, reacts to its own keys; verify.
- [x] 3.3 Write `GalleryView` (list, preview under `ThemeProvider` and `TerminalProvider`, props panel, key hint bar with the active values, help) and the foundation page [REQ-SHOW-04, REQ-SHOW-05, REQ-SHOW-06]. Failing tests first: `GalleryView.test.tsx` for navigation, theme, color, width bound at 40, controls not leaking outside the preview, exit with `esc`, and a reserved-key test; verify.
- [x] 3.4 Add the error-boundary test: a demo that throws shows the `showcase` error panel and exits 1 [REQ-SHOW-04]. Failing test first: the throwing demo fixture; verify.

## 4. Gates, features and docs

- [x] 4.1 Write the PT-BR Gherkin features tagged `@REQ-SHOW-NN` in `app/core/acceptance` (catalog, blocks, errors, progress with redirected stderr, gallery in CI, gallery with `--simulate-tui`) and the traceability rows [REQ-SHOW-02, REQ-SHOW-07, REQ-SHOW-09]. Verify with `task core:acceptance`.
  - Result: `pnpm --filter modular-cli-acceptance run test features/vitrine-de-componentes.feature` (the cucumber config also merges `features/**`) ran 138 scenarios, 138 passed, after `MODULAR_CLI_PUBLISH_CHECK=true task examples:publish:dev`. No step was added, so the Rust executor needs no change; `task core:acceptance:parity` was not run.
- [x] 4.2 Write the package `README.md` and `AGENTS.md` (what it shows, how to run it, why it cannot show `ctx.auth`), add it to the examples README and to `docs/ROADMAP.md` [REQ-SHOW-01]. Verify the documented commands run as written.
- [x] 4.3 Run `pnpm run check` in `app/addons-examples` and record the commands and results.
  - Result: `systemd-run ... -p MemoryMax=10G taskset -c 0-3 pnpm run check` in `app/addons-examples` exited 0 (format, lint, typecheck, boundaries, project refs, evidence, tests with coverage); memory peak 531.7M.

## 5. Development wiring

- [x] 5.1 Add the showcase to the development policy catalog in `app/core/packages/cli/dev/bin-dev.mjs` and the `task cli` documentation, so `task cli -- showcase catalog` works from a clean checkout [REQ-SHOW-09]. Verify by running it and `task cli -- showcase gallery` in a terminal.
- [x] 5.2 Run `task check` at the repository root and `task verify:isolation`; record the commands and results.
  - Result: `systemd-run ... -p MemoryMax=10G taskset -c 0-3 task check` exited 0 (peak 790M, traceability 0 blocking); `task verify:isolation` exited 0 (peak 2.3G).
- [x] 5.3 Update the `modular-cli-addon` skill to point to the showcase as the visual reference; verify the link resolves.

## Workflow follow-up

- Create the branch from `origin/main` before applying, commit by task group, and open the PR after archiving (AGENTS.md).
- Archive the change after review and sync the specs.
