# Proposal

## Why

The documentation is split across two shallow sources. The site in `app/docs` has 16 short pages (several under 20 lines), while detailed material sits in `docs/*.md` and drifts from the code. Whole features have no page: `--watch` and development links, the Showcase and block vocabulary, telemetry, diagnostics, installation and distribution from the Addon author's side. Only one terminal scenario (Hello) is captured, and no component shows how it behaves live.

## What Changes

- **Site imports every accepted ADR by scanning `docs/adr/`** instead of the fixed list in `reviewed-content.ts` (ADRs 0013 to 0017 are missing today). Proposed and superseded ADRs stay out. `GLOSSARY.md` stays English-only. `docs/CLI_STRUCTURE.mmd` and more `*.flow.mmd` files (command execution, watch, self-update) join the imported diagrams.
- **Addon authoring track**: a real index with an ordered path (first Addon, headless blocks, TUI, permissions, testing, install and distribute); a rewritten install-and-distribute guide replacing `docs/INSTALACAO.md` and `docs/ADDON_DISTRIBUTION.md`; a `--watch` page; a Showcase page.
- **User track and Architecture**: pages for login and session, self-update and troubleshooting; Host lifecycle, two-stage loading, policy, telemetry and diagnostics rewritten from `docs/ARCHITECTURE.md`, `docs/OBSERVABILIDADE.md` and `docs/DIAGNOSTICO.md`.
- **Reference**: global flags, the `--json` envelope and exit codes.
- **`CONTRIBUTING.md` at the repository root**: how to contribute (OpenSpec is mandatory, branch and commit rules, review attention points). The content of `docs/EVIDENCIA_DE_TESTES.md` that still applies moves into it.
- **Real terminal examples** beyond Hello: Showcase catalog, `--json`, an error and an empty `addon list`.
- **Automated component GIFs**: one landscape, infinitely looping GIF per public TUI component plus one gallery overview, generated from recorded gallery sessions with `agg`, committed under `docs/media/` so plain Markdown can embed them, and shown on each component's reference page and in the Showcase and `tui-components` READMEs.
- **Removed**: `docs/ARCHITECTURE.md`, `docs/OBSERVABILIDADE.md`, `docs/DIAGNOSTICO.md`, `docs/EVIDENCIA_DE_TESTES.md`, `docs/INSTALACAO.md`, `docs/ADDON_DISTRIBUTION.md`, after their content is rewritten. `docs/CLI_STRUCTURE.mmd`, `docs/ACP_WRAPPERS.md` (idea still in progress, kept out of the site), `docs/RASTREABILIDADE.md` (generated), `docs/adr/` and `docs/agents/` stay.
- Non-goals: a changelog (the page stays a placeholder), a PT-BR glossary, a GIF of the `--watch` restart (it needs a scenario step that edits files, deferred), hosting, any change to CLI behavior or public contracts.

## Capabilities

### New Capabilities

- `component-demo-gifs`: Reproducible, versioned animated demonstrations of every public TUI component, generated from the real gallery.

### Modified Capabilities

- `documentation-site`: ADR import by scan, imported repository diagrams, Addon authoring track, Architecture content, extra terminal scenarios, `CONTRIBUTING.md` as the contributor entry point.
- `documentation-experience`: Component reference pages embed their demo; the Addon track gets an ordered path.
- `development-workflow`: `task docs:gifs`, the `agg` tool check and the contributor guide requirement.

## Impact

Risk level is rules. Affected project is `app/docs` (importer, capture planner and workspace, reference pages, MDX content) plus root files (`CONTRIBUTING.md`, `README.md`, `Taskfile.yml`, `scripts/check-tools.mjs`, `docs/`). `app/addons-examples/packages/showcase` is read, not changed. The capture planner allowlist widens beyond the Hello commands, which needs code review per ADR 0019. SDK, TUI components, manifest `apiVersion`, permissions, exit codes and JSON contracts stay unchanged; existing Addons need no migration.

New ADR 0021 records versioned GIFs as a scoped exception to ADR 0019 (scenarios, not recordings, are versioned) and the `agg` dependency. ADR 0018 and 0019 are extended, not replaced. ADR 0020 is `proposed` and stays out of the site until accepted. Uses CLI, Host, Addon, Supervisor and Block from `GLOSSARY.md`.

Residual risks: GIF bytes may not be reproducible between `agg` runs, so the gate checks presence and freshness inputs rather than bytes; README images use relative paths, which break outside GitHub.
