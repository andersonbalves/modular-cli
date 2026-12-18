# Tasks

Order: `app/api` -> publish with `task dev:sync-api` -> `app/core` -> `app/addons-examples`. Inside each group, write the named failing test first (Red), then the code (Green), then refactor. Core (pure) before shell. Requirement IDs are in brackets. `<pkg>` means the package's own `pnpm run check`.

## 1. ADR and vocabulary

- [x] 1.1 Write ADR 0016 "Host-owned headless presentation over a shared pure UI core" (context, decision, consequences, alternatives from design D1 and D2) and add it to `docs/adr/README.md`; verify `pnpm run evidence` and the docs link check still pass.
- [x] 1.2 Add Block, Presentation, UI port and UI core to `GLOSSARY.md` with their "Avoid" aliases; verify every term used in this change's artifacts appears in the glossary.

## 2. `ui-core` package (app/api)

- [x] 2.1 Scaffold `packages/ui-core` (`@modular-cli/ui-core`, `src/domain` only, no dependencies, ESM, build script like the siblings) and register it in `boundaries.config.ts`, `evidence.config.ts`, the project `tsconfig`, `publish-dev` ordering and the contract smoke script [REQ-DEV-03, REQ-VIS-01]. Failing test first: the boundary gate fixture where `ui-core` imports `@modular-cli/sdk` must fail; verify `pnpm run boundaries` and `pnpm run build` pass.
- [x] 2.2 Move tokens, palettes, `resolveToken`, `colorEnabledFor`, the theme resolution and the reserved-key tables from `tui-components/src/domain` into `ui-core`, keeping git history, and re-export them from `tui-components` unchanged [REQ-TUI-10, REQ-VIS-04]. Failing test first: `ui-core` twin tests moved with the code, plus a `tui-components` test that every previous export still resolves; verify both suites pass.
- [x] 2.3 Move `columnWidths`, `truncate`, `tableLines`, `treeLines` and `viewportWindow` into `ui-core` with their twins and property tests [REQ-VIS-01, REQ-TUI-05]. Verify the existing `components.pbt.test.tsx` width properties still pass unchanged.
- [x] 2.4 Add `sanitize` (C0/C1 controls except newline and tab, CSI, OSC, DCS and APC sequences). Failing tests first: `sanitize.test.ts` (examples from REQ-PRES-05) and `sanitize.pbt.test.ts` (idempotent, no ESC or forbidden control in output) [REQ-PRES-05].
- [x] 2.5 Add the status kinds (symbol, label, token) used by `StatusAlert` and by `status` blocks, and the spinner frames, as data in `ui-core` [REQ-VIS-03]. Failing test first: `status-kinds.test.ts` listing each level's symbol and label; verify `StatusAlert` output is unchanged.
- [x] 2.6 Add `progressLine(state, width)` (determinate and indeterminate) and the pure progress reducer (clamp, monotonic, terminal `done` and `fail`). Failing tests first: `progress-line.pbt.test.ts` (width bound, monotonic in value, 0% and 100% edges) and `progress-reducer.pbt.test.ts` (value in `[0, total]`, finished handle immutable) [REQ-PRES-08, REQ-TUI-08].
- [x] 2.7 Add a lint or boundary check that rejects literal color values outside the palette definitions in `ui-core` and in the Host renderer, and the purity guard (no `node:` import, no `process`, no `Date`) for `ui-core` [REQ-VIS-04, REQ-VIS-01]. Failing test first: a gate fixture with a literal color and one with `import "node:fs"`; verify `pnpm run lint` and `pnpm run boundaries` fail on them and pass on the tree.

## 3. SDK contract (app/api)

- [x] 3.1 Define the `Block` union and the `BLOCK_KINDS` list, `HeadlessOutput { data, blocks? }` (removing `message` and `table`), `UiPort` with its handles, and `HeadlessContext` in `sdk/src/domain`, exported from the main entry [REQ-ADDON-05, REQ-PORT-01, REQ-PORT-10]. Failing test first: a type-level test that `HeadlessContext` extends `AddonContext` and that `message` and `table` no longer exist; verify `pnpm run typecheck`.
- [x] 3.2 Add the pure block decoder (kinds, nesting limit of 3, table keys within columns) returning `Result<Block[], CliError>` and the new codes `INVALID_ADDON_OUTPUT` and `TUI_REQUIRED` in the catalog [REQ-PRES-01, REQ-PRES-03, REQ-CMD-05]. Failing tests first: `decode-blocks.test.ts` (each scenario of REQ-PRES-01 and REQ-PRES-03) and `decode-blocks.pbt.test.ts` (never throws on any input); verify the error catalog test lists the new codes with category and exit code.
- [x] 3.3 Make `loadHeadless` optional, require at least one loader, and make mode resolution return `tui` for a command without `loadHeadless` [REQ-ADDON-05, REQ-ADDON-06, REQ-ADDON-09]. Failing tests first: `command-definition.test.ts` (no loader fails with the command path; view-only is valid) and `resolve-mode.pbt.test.ts` updated; verify the manifest JSON schema and `contract-smoke` pass.
- [x] 3.4 Update the testing kit: the fake `ui` with recorded events, `createTestContext` returning a headless context, the block rendering helper `renderBlocks` (host rules, no color) and `verifyAddon` checks for valid blocks and no direct terminal writes (instrument `process.stdout.write` and `console` during fixtures) [REQ-TKIT-02, REQ-TKIT-08, REQ-TKIT-10]. Failing tests first: `create-test-context.test.ts` (ui recorded), `verify-addon.test.ts` (writing handler fails the check without aborting; invalid blocks named), `render-blocks.test.ts`; verify the conformance contract tests pass.

## 4. TUI components (app/api)

- [x] 4.1 Implement `ProgressBar` using `progressLine` and semantic tokens only, determinate and indeterminate [REQ-TUI-08]. Failing test first: `ProgressBar.test.tsx` with `ink-testing-library` (50%, out of range, indeterminate advances) and a width property in `components.pbt.test.tsx`; verify `NO_COLOR` output keeps the percentage.
- [x] 4.2 Implement `TaskList` with the five statuses and the animated `running` [REQ-TUI-09]. Failing test first: `TaskList.test.tsx` (distinct symbols under `NO_COLOR`, ellipsis, width bound); verify.
- [x] 4.3 Switch the remaining components to `ui-core` imports and export `ProgressBar` and `TaskList` from the public entry [REQ-TUI-05, REQ-TUI-10]. Verify `<pkg>` for `tui-components` passes with coverage and that the exports list test names every export.
- [x] 4.4 Run the api gates and publish for development: `pnpm run check` in `app/api`, then `task dev:sync-api`; record the commands and results in the PR, and verify `core` and `addons-examples` resolve the new versions [REQ-DEV-03, REQ-DEV-06].

## 5. Host renderer and ui adapter (app/core, `cli`)

- [x] 5.1 Update `cli` and `engine` dependencies to the published api versions and add `ui-core` to `cli` only; extend `boundaries.config.ts` so `engine` and modules importing `ui-core` fail [REQ-GATE-06]. Failing test first: a boundary gate fixture where `engine` imports `ui-core`; verify `pnpm run boundaries`.
- [x] 5.2 Replace `render-human.ts` rendering of `message` and `table` with `renderBlocks` (theme, `NO_COLOR`, width, sanitize), keeping the failure format unchanged and the fallback to indented `data` [REQ-PRES-02, REQ-PRES-04, REQ-PRES-05, REQ-CMD-06]. Failing tests first: `render-blocks.test.ts` (one case per kind and per scenario of REQ-PRES-04) and `render-blocks.pbt.test.ts` (no line wider than the width at any width, blocks and nesting); verify.
- [x] 5.3 Validate the handler's blocks in the engine run path before writing and map a failure to `INTERNAL/INVALID_ADDON_OUTPUT`, honoring `--json` [REQ-PRES-03, REQ-EXEC-06]. Failing test first: an engine `.int.test` with a handler returning an unknown block, in human and `--json` modes; verify exit code 1 and the envelope.
- [x] 5.4 Implement the stderr coordinator and the `ui` adapter in `cli/src/adapters/outbound/ui` (animated, milestones, silent; injected clock, timers, TTY and CI facts; cursor hide and restore; throttling; cancellation cleanup; write errors ignored) [REQ-PRES-06 to REQ-PRES-10]. Failing tests first: `ui-adapter.int.test.ts` with a fake TTY stderr, fake timers and clock for each row of the output-mode table, handle left open, Ctrl+C, closed stderr, and logger interleaving; verify.
- [x] 5.5 Build the headless context with a deferred `ui` provider in `wire.ts` and the engine, and give views the context without `ui` [REQ-EXEC-01, REQ-PORT-01]. Failing test first: an engine `.int.test` (handler has `ui`, view does not) and the module-load gate cases (a headless command with blocks and `ui` loads no `react` or `ink`; `--help` still loads none) [REQ-CMD-10, REQ-GATE-11]; verify `bin.int.test.ts` and the gate.
- [x] 5.6 Make a view-only command fail with `VALIDATION/TUI_REQUIRED` when the TUI cannot open, and mark it interactive in help [REQ-CMD-05, REQ-CMD-03]. Failing test first: dispatch `.int.test` for CI, `--no-tui` and `--json`; verify exit code 2 and the envelope.
- [x] 5.7 Write `present-output.flow.mmd` and `progress-handle.flow.mmd` from design.md (names unique in the project, REQ-GATE-17), the README traceability table linking the tests above, and run the parity suite `visual-parity.int.test.ts` comparing `renderToString` of `DataTable`, `TreeView`, `StatusAlert` and `ProgressBar` with the Host renderer at several widths and themes [REQ-VIS-03]. Verify `pnpm run evidence` reports every new file with its twin.
- [x] 5.8 Migrate the built-in modules (`addon-manager`, `config-manager`, `self-manager`, `auth-manager`) and the scaffold generator to blocks, `ui` where they wait, and the new lint rules and conformance test in the generated project [REQ-SCAF-04]. Failing tests first: updated handler and flow tests per module and `plan-scaffold.test.ts`; verify `test-generated-project.mjs` in the acceptance scripts passes.
- [x] 5.9 Write the PT-BR Gherkin scenarios tagged `@REQ-PRES-NN`, `@REQ-VIS-NN` and `@REQ-CMD-05` (human, `--json`, `NO_COLOR`, redirected stderr, view-only command in CI), update the affected existing features, and run `task core:acceptance`; verify they pass on both executors if the parity task is part of the project check.
- [x] 5.10 Run the core gates: `pnpm run check` in `app/core`; record the commands and results.

## 6. Examples (app/addons-examples)

- [x] 6.1 Update example dependencies to the published versions and migrate `hello`, `skills` and `devin` handlers to blocks and `ui`, with their twins and the conformance contract tests [REQ-ADDON-05, REQ-TKIT-08]. Failing tests first: the updated `*.handlers.test.ts` and `conformance.contract.test.tsx`; verify `pnpm run check` in `app/addons-examples`.
- [x] 6.2 Confirm no example declares `ui-core` and `tui-components` stays the only UI dependency [REQ-VIS-02]. Failing test first: a gate fixture with an addon declaring `ui-core`; verify `pnpm run boundaries`.

## 7. Documentation and skills

- [x] 7.1 Update the `modular-cli-addon` skill (`.claude/skills/modular-cli-addon`) with the block vocabulary, `ui`, `HeadlessContext`, view-only commands and the lint rules; verify the skill examples compile against the SDK.
- [x] 7.2 Update `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` (this change, the showcase and watch changes that follow, and the link to `docs/ACP_WRAPPERS.md`), and the README of each touched package; verify links resolve.

## 8. Integration

- [x] 8.1 Run `task check` at the repository root and `task verify:isolation`; verify both pass and record the commands and results.
- [x] 8.2 Run the CLI by hand with `task cli -- <command>` for one command per migrated module, in a TTY, with `NO_COLOR=1`, with stderr redirected and with `--json`; verify the outputs match the scenarios.

## Workflow follow-up

- Create the branch from `origin/main` before applying, commit by task group, and open the PR after archiving (AGENTS.md).
- Archive the change after review and sync the specs.
