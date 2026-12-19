# Proposal

## Why

The site has no page that teaches how to use each TUI component. The component GIFs only appear deep in the generated API reference, record the whole gallery (a walk down the list) instead of the component, and start with an empty black frame. The gallery GIF shows only three components. The props of a component are not shown on its page (only on the separate `<Name>Props` page, and 36 of 47 props have no description), which already falls short of REQ-DX-07, and guides keep hand-written field tables that drift from the code.

## What Changes

- A **Componentes TUI** group in the Addon path: one guide page per public visual component of `@modular-cli/tui-components` (what it is for, when to use it and when not, a minimal example, its keys, its GIF and its props table), plus an index with the gallery overview.
- **Isolated component demos**: the Showcase gains `showcase demo <Component>`, an interactive command that renders only that component's existing demo, focused and full width, and exits on `esc` or `q`. GIFs record this command instead of the gallery, so each GIF shows only the component in use.
- **GIF format**: no empty leading frame (recording starts at the first painted frame); the gallery overview walks through every catalog component.
- **Generated type tables**: an MDX component renders a Fumadocs `TypeTable` from the TypeDoc reference already generated for `sdk`, `sdk-testing` and `tui-components`, by package and export name. Component guides, the API reference page of each component (its props, resolved from its first parameter) and guides that list SDK fields (blocks, command definition, manifest, view props) use it instead of hand-written tables.
- **Descriptions from TSDoc, in English**: every prop of a public component and every field of an SDK type shown in a generated table gets a TSDoc description in English, the single source (user decision). The surrounding guide text stays in PT-BR. The build fails when a table would show a field without a description.
- Fix the requirement IDs cited in the GIF code comments, which drifted from the archived spec (`REQ-GIF-05`/`06`).

No public contract changes: TSDoc comments do not change exports, types or rendered output of `tui-components` or `sdk`. `showcase demo` is a new command of an example Addon; existing Showcase commands are unchanged.

Non-goals: a GIF for `--watch`; translating TSDoc; tables for types no guide shows; changing the published routes of the API reference.

## Capabilities

### New Capabilities

- `component-guides`: per-component usage guides in the Addon path, and generated type tables (from the TypeDoc reference, with required descriptions) reusable in any documentation page.

### Modified Capabilities

- `component-demo-gifs`: recording source becomes the isolated `showcase demo` command; no empty leading frame; the overview walks every component; demos also appear on the component guides.
- `showcase-addon`: adds the `showcase demo <Component>` command to the command set.
- `documentation-experience`: a component's API reference page shows its props table next to its signature.

## Impact

- **Projects**: `app/addons-examples` (Showcase command, view and tests), `app/api` (TSDoc only, in `tui-components` and `sdk`), `app/docs` (MDX component, pages, GIF scenarios, build check), `docs/media/**` (regenerated GIFs).
- **Specs/ADRs**: no new architectural decision; ADR 0021 still holds (GIFs are generated from the Showcase and versioned). The ADR's wording "records it through the existing capture adapter" stays true.
- **Risk level**: rules. Example Addon gains a command; docs build gains a failing check (missing descriptions); public packages change only in comments. Publishing the Showcase change follows the existing development publishing flow.
- **Glossary**: no new term (Showcase, Addon, Block already defined).
