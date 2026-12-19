# @modular-cli/addon-showcase (agent guide)

Reference addon that shows every public TUI component, presentation block and `ui` behavior. Built exclusively on `@modular-cli/sdk` and `@modular-cli/tui-components` (never imports `module-api` or `engine`). It declares no permissions, so it cannot demonstrate `ctx.auth`.

- **Layout:** `src/domain/` (pure: `catalog.ts`, `completeness.ts`, `block-samples.ts`, `error-demos.ts`, `numbers.ts`), `src/adapters/inbound/showcase.handlers.ts` (lazy headless handlers), `src/tui/` (`GalleryView.tsx`, `DemoView.tsx`, `FoundationPage.tsx`, pure `gallery.state.ts` and `demo.state.ts`, `demos/`), `src/index.ts` (manifest, seven commands, `showcase gallery` view-only, `showcase demo` with both modes).
- **Catalog is the single source.** The gallery lists `COMPONENT_ENTRIES`; `showcase catalog` prints all entries; `completeness.contract.test.ts` ties them to the real exports of `tui-components`, the SDK's `BLOCK_KINDS` and the keys of `UiPort`.
- **Adding a component to `tui-components`:** the contract test fails until you add a catalog entry plus a demo in `src/tui/demos/` and register it in `demos.ts`, or classify the export as foundation or excluded (with a reason) in `completeness.ts`. Adding a block kind: `BLOCK_SAMPLES` is typed `Record<BlockKind, …>` and will not compile until it has samples; add a catalog entry too. Adding a `ui` method: add it to `UI_METHODS` and the catalog.
- **Deterministic and effect free:** fixed sample data only; no files, environment, network or `auth`. Animated demos take `tickMs` so tests can shorten it; `showcase progress|spinner --delay 0` is immediate.
- **Gallery keys:** the reducer in `gallery.state.ts` is pure. While the preview is focused only `esc`, `ctrl+c` and `?` belong to the gallery; a focused `TextInput` keeps `?`.
- **No Node types here:** the package tsconfig has `types: []`, so timers are declared locally where used (`showcase.handlers.ts`, `demos/use-tick.ts`).
- **Running it:** `MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/showcase task cli -- showcase catalog` (after `pnpm run build` here), or install `@modular-cli/addon-showcase@dev` after `task examples:publish:dev`. The acceptance feature is `app/core/acceptance/features/vitrine-de-componentes.feature`.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
