# @modular-cli/ui-core (agent guide)

Pure visual identity shared by `tui-components` and the Host renderer: theme tokens and palettes, status symbols, `sanitize`, spinner frames and the layout functions (`tableLines`, `treeLines`, `progressLine`, column widths). Only `src/domain`: no I/O, no `node:` imports, no `process`, no `Date`, no `react` or `ink` (ADR 0016).

**Allowed dependencies:** none. Addons and `engine` never declare it; only `tui-components` and `cli` do. Enforced by `pnpm run boundaries`.

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/ui-core run build
```

Tests: unit twin `<name>.test.ts` beside each behavioral file; property tests use `.pbt.test` (ADR 0015).
