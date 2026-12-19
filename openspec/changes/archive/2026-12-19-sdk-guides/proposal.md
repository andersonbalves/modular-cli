# Proposal

## Why

An Addon author learns the SDK today from four tutorial pages and a generated reference of about 120 exports with few descriptions. There is no page per SDK area (manifest, commands, handlers, views, ports, errors, `Result`), no single place that explains how a command returns a response and which kinds of response exist (data, blocks, failures, envelopes, exit codes), and nothing explains why the SDK is built around functional programming or how to write an Addon in that style. `component-guides` gives each TUI component a guide; the SDK deserves the same, and can reuse its generated type tables.

## What Changes

- An **SDK** group in the Addon path, next to **Componentes TUI**, with one guide per SDK area, each with purpose, a compilable example and generated type tables: `defineAddon` and the manifest; `defineCommand` (arguments, options, examples, mode resolvers); headless handlers (`HeadlessModule`, `HeadlessContext`, `CommandInput`, `ExecutionEnv`); TUI views (`TuiModule`, `TuiViewProps`, link to Componentes TUI); the ports `ui`, `auth`, `config`, `logger` and `telemetry`, one page each; errors (`CliError`, `cliError`, categories, catalog, exit codes); `Result` and its helpers re-exported by the SDK; decoding input with Standard Schema (`decode`); and the testing kit (`sdk-testing`).
- A **Respostas** group: how a handler returns (`Result<HeadlessOutput, CliError>`), how the Host renders it for people and for `--json`, and one page per response kind: data, each of the eight block kinds (with the real output captured from `showcase blocks --kind <kind>`), failures by category (real output from `showcase errors --category <category>`, with exit code), success and failure envelopes, and exit codes. The set of block and category pages follows the SDK vocabulary; the build fails on a missing or orphan page.
- A **Programação funcional** group: why the SDK uses functional programming (errors as values, a pure core and an imperative shell, determinism for tests and replay, single instances of shared libraries), and good practices for Addons, each with a compilable example: return `Result` instead of throwing, chain with `andThen`/`safeTry`, decode at the boundary, keep handlers thin and logic pure, immutable data with `readonly`, exhaustive matching with `match`, effects only through ports, test pure code without mocks. It links ADR 0001, ADR 0002, ADR 0011 and ADR 0016.
- `blocos.mdx`, `primeiro-addon.mdx` and `testes.mdx` stay as the tutorial path and link to the new reference-style guides instead of repeating them; content moved out of them lives in one place (REQ-DOC-12).
- English TSDoc on the SDK and `sdk-testing` exports and fields the new guides show in generated tables (the check from `component-guides` enforces it).

No public contract changes (comments only). The capture planner's fixed command table gains rows for `showcase blocks --kind <kind>` and `showcase errors --category <category>`, reviewed in this change as ADR 0019 requires.

Non-goals: one page per exported symbol (the generated reference keeps that role); privileged `module-api` contracts; rewriting ADRs.

## Capabilities

### New Capabilities

- `sdk-guides`: guides per SDK area and for the testing kit, the response guide with one page per response kind, and the functional programming guides, with completeness checks against the SDK vocabulary.

### Modified Capabilities

- `documentation-site`: the Addon path (REQ-DOC-08) gains the SDK, Respostas and Programação funcional groups; real output examples (REQ-DOC-10) extend to every block kind and every error category of the Showcase.

## Impact

- **Projects**: `app/api` (TSDoc only in `sdk` and `sdk-testing`), `app/docs` (pages, examples, capture scenarios and planner table, completeness checks). No change in `app/core` or the Showcase (its `blocks --kind` and `errors --category` commands exist).
- **Depends on** `component-guides` (generated type tables, name-matching check, compiled examples); this change is applied after it.
- **Risk level**: rules. The docs build gains checks; the capture table widens by reviewed rows.
- **ADRs/Glossary**: no new decision; the FP pages explain ADR 0001, 0002, 0011 and 0016. Terms follow `GLOSSARY.md` (Addon, Host, Block); add a term only if a page needs one that is missing.
