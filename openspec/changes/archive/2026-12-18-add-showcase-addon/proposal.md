# Proposal

## Why

The terminal design system and the headless presentation vocabulary have no living reference: authors read types, and maintainers cannot see a component or a block without writing a throwaway command. A showcase Addon gives one place to see every component, block, spinner and progress bar as the Host really renders them, in both themes, with and without color, at several widths. It is also the reference implementation of the visual identity and the source of faithful terminal demonstrations for the documentation site.

## What Changes

- Add the example Addon `@modular-cli/addon-showcase` (id and prefix `showcase`) to `app/addons-examples`, built only on the public SDK and `tui-components`.
- Add an interactive gallery (`showcase gallery`, view-only): a catalog of every `tui-components` component with a live preview, switchable theme (`dark`/`light`), color on or off, and preview width, and an interaction mode for the input components.
- Add headless demonstrations: `showcase blocks` (one sample per block kind), `showcase progress`, `showcase spinner`, `showcase errors`, and `showcase catalog` (a table of everything the showcase covers and where to see it).
- Add a completeness guard: a test fails when `tui-components` gains an export, or the SDK gains a block kind or `ui` method, that the showcase neither demonstrates nor explicitly excludes with a reason.
- Register the Addon in the development policy and in the example publishing flow.
- Non-goals: `--watch` (next change), agent components, new components or blocks, visual regression images, hosting, and any change to the SDK or `tui-components`.

## Capabilities

### New Capabilities

- `showcase-addon`: what the showcase Addon exposes (gallery, headless demonstrations, catalog), its determinism and absence of side effects, and the completeness guard that ties it to the public components, blocks and `ui` port.

### Modified Capabilities

None. This change adds an example Addon and no requirement of an existing capability changes.

## Impact

Risk level: **rules** (no contract change). Affected project: `app/addons-examples` (new package) plus the development policy in `app/core/packages/cli/dev/bin-dev.mjs` (catalog entry, development only). Depends on `add-visual-foundation`: it needs `blocks`, `ui`, `ProgressBar`, `TaskList`, view-only commands and `BLOCK_KINDS`. No migration for existing Addons. The showcase runs as a `community` Addon with no granted permissions, so it cannot demonstrate `ctx.auth`; this is stated in its README. Uses CLI, Host, Addon, SDK and TUI components from GLOSSARY.md. No new ADR: the decision to keep a completeness guard is recorded in design.md.
