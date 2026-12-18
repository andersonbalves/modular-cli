# Proposal

## Why

Headless commands have no shared visual language: an Addon returns a free `message` and a `table`, so every Addon words and formats its output differently, and nothing can show progress while a command works. The TUI has a design system (`tui-components`), but its tokens, symbols and layout math are locked behind Ink and React, so the Host's headless output cannot reuse them. Building the showcase, the watch mode and any future agent wrappers on top of this would multiply the divergence. The project is not in production yet, so the contract can change now at no migration cost.

## What Changes

- Add `@modular-cli/ui-core` (project `app/api`): a pure, React-free package holding theme tokens and palettes, status symbols, text sanitization, spinner frames, the layout functions (`tableLines`, `treeLines`, `progressLine`, column widths) and the blocks-to-lines renderer. `tui-components` and the Host consume it. Addons never declare it.
- **BREAKING** Replace `HeadlessOutput.message` and `HeadlessOutput.table` with a closed vocabulary of presentation blocks (`status`, `text`, `table`, `tree`, `keyValue`, `section`, `list`, `code`). The Host renders them with the active theme, honoring `NO_COLOR`, terminal width and non-TTY output, and sanitizes every string. `data` stays the machine contract; blocks never enter the JSON envelope.
- **BREAKING** Split the execution context: headless handlers receive a `HeadlessContext` that adds `ui` (`spinner`, `progress`); Ink views keep the plain `AddonContext` and use components. `ui` never writes to stdout, never fails a command and stays silent when stderr is not a TTY unless `--verbose`.
- **BREAKING** Make `loadHeadless` optional. A command with only `loadTui` fails outside an interactive terminal with a standard error.
- Add `ProgressBar` and `TaskList` to `tui-components`, rendering through the same pure functions as the headless renderer.
- Extend `verifyAddon` and the scaffold so the identity is the path of least effort: headless code must not write to `process.stdout` or `console`, blocks must render, and generated projects use blocks and `ui`.
- Migrate the built-in modules and the example Addons to blocks.
- Non-goals: the showcase Addon and its gallery, `--watch`, the `link:` toggle (later changes); agent and ACP components (see `docs/ACP_WRAPPERS.md`); headless streaming or NDJSON; new Addon permissions; changing what a TUI view may render.

## Capabilities

### New Capabilities

- `headless-presentation`: the block vocabulary, the Host renderer, sanitization of Addon text, and the `ui` port (spinner and progress) with its TTY, CI, `--verbose` and `--json` behavior.
- `visual-identity`: one shared, pure source of tokens, symbols and layout functions, so TUI and headless output of the same concept render the same text; parity evidence between them.

### Modified Capabilities

- `tui-components`: `ProgressBar` and `TaskList`; components consume the shared pure package (REQ-TUI-05, REQ-TUI-08 to REQ-TUI-10).
- `addon-contract`: `loadHeadless` optional, `HeadlessOutput` carries blocks (REQ-ADDON-05, REQ-ADDON-06, REQ-ADDON-09).
- `addon-execution`: headless and TUI contexts differ by `ui` (REQ-EXEC-01).
- `addon-ports`: `HeadlessContext` and the `ui` port (REQ-PORT-01, REQ-PORT-10).
- `command-dispatch`: block rendering in human output, the view-only command outside a TTY, boot cost with blocks and `ui` (REQ-CMD-05, REQ-CMD-06, REQ-CMD-10).
- `addon-testing-kit`: fake `ui`, rendering helper, new conformance checks (REQ-TKIT-02, REQ-TKIT-08, REQ-TKIT-10).
- `addon-scaffolding`: generated project follows the visual identity (REQ-SCAF-04).
- `development-workflow`: package list and publishing order include `ui-core` (REQ-DEV-03).
- `quality-gates`: package boundaries cover `ui-core` (REQ-GATE-06).

## Impact

Risk level: **critical** (public contract). Affected projects: `app/api` (new `ui-core`, `sdk`, `tui-components`), `app/core` (`cli` renderer and `ui` adapter, `engine` context, the three modules), `app/addons-examples` (`hello`, `skills`, `devin`). Existing Addons must migrate their headless output; no compatibility layer is kept (project not productive). The `modular-cli-addon` skill, `GLOSSARY.md` (Block, Presentation, UI port) and a new ADR 0016 (host-owned headless presentation over a shared pure UI core) are updated. Dependency rules gain: `tui-components -> ui-core`, `cli -> ui-core`, `sdk -> ui-core` (testing entry only, so `renderBlocks` in the testing kit equals the Host); Addons and `engine` never depend on `ui-core`. Boot cost: `ui-core` is pure and small; `--help` and `--version` still load no react, ink or addon.
