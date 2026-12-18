# 0016. Host-owned headless presentation over a shared pure UI core

- Status: accepted
- Date: 2026-12-18

## Context

A headless command returned a free `message` and a `table`, so every Addon worded and formatted its output differently, and nothing could show progress while a command worked. The TUI has a design system, but its tokens, symbols and layout math sit behind Ink and React, which the Host must not load for headless commands (ADR 0002, REQ-CMD-10). The project is not in production, so the contract can change now at no migration cost.

## Decision

- **A pure `@modular-cli/ui-core` package** in `app/api` holds tokens, palettes, status symbols and labels, `sanitize`, spinner frames, the layout functions (`columnWidths`, `truncate`, `tableLines`, `treeLines`, `viewportWindow`, `progressLine`) and `renderBlocks`, the pure blocks-to-lines renderer with a `Paint` callback for color. It has only a `domain/` layer, no dependencies and no I/O. `tui-components` re-exports what its entry already exposed and depends on it; `cli` depends on it for the renderer and supplies the ANSI `Paint`; the SDK testing entry depends on it so the testing kit's `renderBlocks` is the Host's text without color. Addons and `engine` never declare it, and the SDK main entry never imports it.
- **Blocks are presentation, `data` is the contract.** `HeadlessOutput` is `{ data, blocks? }`, where `blocks` come from a closed vocabulary (`status`, `text`, `table`, `tree`, `keyValue`, `section`, `list`, `code`) that the Host renders with the active theme, `NO_COLOR` and the terminal width, after sanitizing every string. Blocks never enter the JSON envelope. `message` and `table` are removed with no compatibility layer.
- **The `ui` port is Host-owned and handler-only.** A headless handler receives a `HeadlessContext` that adds `ui` (`spinner`, `progress`); a view keeps the plain `AddonContext`. `ui` writes to stderr only, never throws, never changes the outcome and stays silent when stderr is not a TTY unless `--verbose`.
- **`loadHeadless` is optional.** A view-only command fails with `VALIDATION/TUI_REQUIRED` when the TUI cannot open.
- **Identity is the easy path.** `verifyAddon` detects direct terminal writes, the scaffold emits blocks and `ui`, and the new lint rules forbid `console` and `process.stdout` in headless code.

## Consequences

- One breaking change to the Addon contract, paid once, before anyone depends on it. Existing modules and examples migrate in the same change.
- The Host cannot stop an in-process `process.stdout.write`; conformance and lint detect it.
- Headless and TUI output of the same concept are textually equal by construction and checked by a parity suite.
- Widths are measured in code points; East Asian wide characters misalign and are a known limitation.
- Adding a block kind is a Host and contract change, never an Addon extension.

## Alternatives considered

- **Keep the layout code in `tui-components` behind a subpath.** Rejected: the package still declares React and Ink peers and a stray top-level import could regress REQ-CMD-10.
- **Put it in `sdk`.** Rejected: the SDK is the contract every Addon downloads and tokens are not contract. The SDK does depend on it, but through the testing entry only.
- **Duplicate it in `cli` with a parity test.** Rejected: constants are cheap to copy, layout algorithms are not.
- **Free ANSI strings or a markdown string for headless output.** Rejected: no `NO_COLOR` control, injection risk and an open grammar with ambiguous widths.
- **A JSX-like tree for headless.** Rejected: it brings React back into the headless path.
