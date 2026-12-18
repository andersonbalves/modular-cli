# Design

## Context

Example Addons live in `app/addons-examples/packages/*`, depend only on the SDK and `tui-components` from the registry, and follow `src/{domain,adapters/inbound,tui}`. `tui-components` provides `ThemeProvider` (theme and `colorEnabled`) and `TerminalProvider` (fixed width), so a view can render a preview under different settings than its own. Reserved keys are `ctrl+c`, `esc` and `?`. The development entry `bin-dev.mjs` carries a development policy with a catalog of example packages. See proposal.md for motivation and `add-visual-foundation` for the blocks, `ui`, `ProgressBar`, `TaskList` and view-only commands this change uses.

## Goals / Non-Goals

**Goals:**
- Be the place where the visual identity is visible and the reference implementation of an Addon that follows it.
- Make drift impossible to miss: the catalog is tied to the public exports by a test.
- Stay deterministic so the documentation site can capture its output.

**Non-Goals:**
- Documenting props in prose beyond a short, hand-written list per component.
- Showing components that need host privileges (`auth`) or real data.
- Image or snapshot-based visual regression.

## Decisions

### D1. One catalog, two consumers

A pure `catalog` module lists entries `{ id, kind, title, summary, props, where }` with `kind` in `component`, `block` and `ui`. The gallery renders the `component` entries; `showcase catalog` prints all of them; the completeness test reads them. Demos are not in the catalog data: each `component` entry maps to a demo component by id in `src/tui/demos`, so the catalog stays loadable by the headless command without importing React.

Alternative: derive the catalog from TypeScript declarations at build time. Rejected: it needs a compiler API in the example and produces prose-less entries.

### D2. Completeness guard by classification

The guard imports `@modular-cli/tui-components` and enumerates its runtime exports. Each export must be classified in one of three lists: shown (`catalog` component ids), foundation (providers, hooks and pure helpers such as `ThemeProvider`, `useTheme`, `resolveToken`, `viewportWindow`, shown in the gallery's "Foundation" page as text), or excluded with a reason. For blocks it compares `BLOCK_KINDS` from the SDK with the kinds `showcase blocks` renders; for `ui` it compares the keys of the `UiPort` handles through a `satisfies` type check plus a runtime list. Stale entries also fail.

Alternative: a lint rule. Rejected: exports are a runtime fact and the test is the simplest place that sees them.

### D3. Gallery state machine

```mermaid
flowchart TD
    K["E: key press"] --> R["P: reduce(state, key)"]
    R --> D{"D: focus"}
    D -->|list| L["P: move selection, change controls, or exit on esc"]
    D -->|preview| V["P: forward key to preview, esc returns focus"]
    L --> S["P: new state"]
    V --> S
    S --> W["E: render list, preview under providers, key hints"]
    L -->|esc on list| X["E: onExit(0)"]
```

`gallery.state.ts` is pure: selection, focus (`list` or `preview`), `theme`, `colorEnabled`, `width` preset and `helpOpen`. Keys: `up`/`down` or `j`/`k` move, `enter` focuses the preview, `t` toggles theme, `c` toggles color, `w` cycles width, `?` opens help, `esc` goes back or exits. While the preview is focused, only `esc`, `ctrl+c` and `?` are the gallery's; everything else reaches the preview, which registers its own keys, so the single-letter controls do not conflict with a focused `TextInput`.

The preview is wrapped in `ThemeProvider` and `TerminalProvider` with the state's values; the list, frame and hint bar sit outside them, so controls change only the preview (REQ-SHOW-05). The width presets 40, 60, 80, 120 render the preview in a bordered `Panel` of that width; `auto` uses the terminal's.

### D4. Headless demonstrations

All are plain handlers returning blocks. `blocks` renders fixed samples per kind. `progress` and `spinner` use `ctx.ui` with `setTimeout`-based waits of `--delay` ms (default 60) and finish within about two seconds by default; `--delay 0` makes them immediate and deterministic. `errors --category` maps `validation`, `not-found`, `conflict`, `network`, `auth` and `internal` to a `CliError` with a message and hint. Handlers do not observe cancellation: the demos are short, and the host still clears the active line on cancel (add-visual-foundation REQ-PRES-10).

### D5. Placement and naming

Package `@modular-cli/addon-showcase` in `packages/showcase`, handler files `showcase.handlers.ts` (unique names, REQ-GATE-17), views in `src/tui`, pure state in `*.state.ts`, a twin test per file (ADR 0015). The commands are `["showcase", "<name>"]` because `catalog` and the others must start with the Addon prefix. The development policy gains a catalog entry so `addon install` from the local registry works in development; the embedded policy is not touched.

## Failure mapping

| Failure | CliError | Exit | Message |
|---|---|---|---|
| `showcase blocks --kind` unknown | `VALIDATION/INVALID_BLOCK_KIND` | 2 | lists the valid kinds |
| `showcase errors --category` unknown | `VALIDATION/INVALID_CATEGORY` | 2 | lists the valid categories |
| `showcase gallery` without a terminal | `VALIDATION/TUI_REQUIRED` | 2 | requires an interactive terminal |
| `showcase errors --category <valid>` | the requested category | its exit code | demonstration message and hint |
| A preview throws | boundary: `INTERNAL/UNEXPECTED_FAILURE` | 1 | error panel naming `showcase` |

## Lazy loading

The manifest imports no handler or view. `showcase catalog` imports the catalog module only; `gallery` imports React, Ink and the demos only when it runs. No change to the Host's boot.

## Test strategy

- Unit twins for the catalog, gallery state reducer, handlers and each demo.
- Property tests (`.pbt.test`): the gallery reducer keeps the selection within bounds and never changes the theme while focus is in the preview; `showcase blocks --kind` returns exactly one kind for every kind.
- `ink-testing-library` tests: the gallery navigates, switches controls and exits; preview width never exceeds the preset; the key hint bar shows the active values.
- Contract (`.contract.test`): `verifyAddon` on the manifest, and the completeness guard (D2).
- Gate (`.gate.test`): the example is built only from public packages (existing boundary gate fixture covers it).
- PT-BR Gherkin features tagged `@REQ-SHOW-NN`: `catalog`, `blocks --kind`, `errors`, `gallery` in CI, and the gallery through `--simulate-tui`.

## Risks / Trade-offs

- [The guard produces noise when a harmless helper is exported] -> the foundation and exclusion lists exist for that; adding an entry with a reason is one line.
- [Animated demos make tests flaky] -> `--delay 0` and fake timers in the Ink tests.
- [The gallery's own keys collide with a previewed component] -> focus levels (D3) and a test over every interactive demo.
- [Width presets wider than the terminal] -> the preview clips to the terminal and says so in the hint bar.

## Migration Plan

Additive: a new package in `app/addons-examples`. Rollback is removing it. Apply after `add-visual-foundation` is archived and its api packages are published with `task dev:sync-api`.

## Open Questions

- Whether handlers will receive the abort signal through the SDK so demos can stop on cancel; deferrable, the demos work without it.
