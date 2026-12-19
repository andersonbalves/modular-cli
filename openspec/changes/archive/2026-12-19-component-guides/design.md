# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `app/docs` already generates a public reference from TypeDoc JSON (`generated/{sdk,sdk-testing,tui-components}.json`), normalized by the pure `api-model.ts`; the symbol page renders a Fumadocs `TypeTable` only for exports with `children` (interfaces), so a component (a function) shows none.
- `generate-component-gifs.flow.ts` derives one replay scenario per catalog component that walks the gallery (`↓` × index, `Enter`, keys, `Esc`). The cast starts at process start, so the first frames are an empty terminal. The overview walks three entries.
- A TUI view can only end with a numeric exit code (`TuiViewProps.onExit`); a categorized `CliError` comes only from a headless handler. A command with both loaders and a `resolveMode` runs the TUI only when the resolver says so and a TUI can open (`resolveExecutionMode`).
- The Showcase already has one demo component per catalog id (`DEMOS`), each taking `focused`.
- The capture builds api, core and addons-examples from the working snapshot, so a new Showcase command is available to recordings without publishing.

## Goals / Non-Goals

**Goals:**
- One source for prop descriptions (TSDoc) and for the set of components (the catalog); the build fails on drift instead of a person noticing.
- Reuse the existing reference model, capture adapters, GIF flow and atomic promotion; no second pipeline.

**Non-Goals:**
- Fumadocs `AutoTypeTable` (`fumadocs-typescript`): it would compile TypeScript a second time with a second type model; the TypeDoc JSON is already the site's contract for public exports.
- Changing published API routes or the GIF size.

## Decisions

**1. `showcase demo <Component>` has both modes.** `args: [{ name: "component", required: true }]`, `loadTui` (new `DemoView`), `loadHeadless` (new `demoHandler`) and a `resolveMode` that answers `tui` only when the name is a catalog component and the TUI can open. The headless handler is reached for an unknown name (fails `VALIDATION/UNKNOWN_COMPONENT`, an Addon code like the existing `INVALID_BLOCK_KIND`, exit 2, message listing the names) or when no TUI can open (fails `VALIDATION/TUI_REQUIRED`, exit 2). Alternative: view-only command rendering an error panel and `onExit(2)`; rejected because it cannot report the error category or `--json`.

`DemoView` (Showcase `tui/`) renders `DEMOS[name]` with `focused`, the terminal width minus margins, the title and summary from the catalog and a `KeyHintBar` (`esc sair`). Exit keys: `esc` always; `q` unless the demo is `TextInput` (it types `q`). A pure `demoExitKey(name, key)` in `tui/demo.state.ts` decides it. The catalog's `where` for components becomes `showcase demo <Name>`.

**2. GIF scenarios record `showcase demo`.** `deriveGifScenarios` produces `argv: ["showcase", "demo", id]`, anchors on the demo's key hint `sair`, runs the component's key script, holds (longer for animated ones) and sends `esc`. The overview keeps `showcase gallery` and walks every entry (`↓` × count − 1, about 0.9 s each), toggles the theme and leaves.

**3. No empty leading frame, in the pure core.** A pure `trimLeadingBlank(events, screens)` in `domain/documentation/gifs/` finds the first output chunk after which the visible screen is not blank, merges the earlier chunks' bytes into it (so cursor and mode escapes still apply) and rebases timestamps to 0. The flow applies it before writing the cast. Property: the trimmed cast renders the same final screen and its first event already paints text.

**4. Generated type tables from the reference model.** Pure `typeTableRows(api, exportName)` in `domain/documentation/reference/type-table.ts` returns `Result<Row[], TableError>`: rows with name, type text (existing `describeReflection`), required, default (`@defaultValue` or `defaultValue`), description (existing `commentText`) and link to a referenced export. It resolves an interface or type alias with properties; for a function export it resolves the type of its first parameter (component props), following one reference. Errors: `unknown-export`, `no-properties`, `missing-descriptions` (names each property). Two server components in `src/components/reference/`: `<ApiTypeTable package name />` (any MDX page) and `<ComponentProps component />` (guides and the symbol page). Both throw with the page-visible message on error, which fails `next build` naming the export. Alternative: a build-time JSON of tables; rejected as a second artifact to keep in sync.

**5. Guides as MDX, checked against the catalog.** Pages live in `content/docs/addons/componentes/<kebab-name>.mdx` with an `index.mdx`; `meta.json` lists them in catalog order. The completeness rule generalizes `checkMediaCompleteness` into `checkNamesMatch(components, files, extension, label)` and runs in the build next to the media check, with the catalog JSON the build already captures.

**6. Examples are files that compile.** Each guide's example lives in `app/docs/examples/components/<kebab-name>.tsx` and is shown by `<ExampleCode file />` (reads the file at build, like the TUI previews). The build runs `tsc --noEmit` on `examples/` inside the isolated workspace with `paths` to the snapshot's built `sdk` and `tui-components`, after `buildInputs`, so examples check against the current source. Alternative: twoslash; rejected as a new dependency and a second TypeScript setup.

**7. TSDoc scope.** English TSDoc on every prop of every component props type and on the fields of the SDK types that guides show in tables: `CommandDefinition`, `CommandArg`, `CommandOption`, `AddonManifest`, `TuiViewProps`, `PermissionDeclaration`, `SessionRequirement` and the block types used in `blocos.mdx`. Defaults use `@defaultValue`. The check of decision 4 enforces it per table, so the scope is exactly what is shown.

**Planned pipeline** (updates `flows/generate-component-gifs/generate-component-gifs.flow.mmd`):

```mermaid
flowchart TD
  C0[E: agg --version] --> C1{D: agg present?}
  C1 -- no --> F2[F: converter-missing, exit 2]
  C1 -- yes --> W[E: isolate sources, build api, core, Showcase]
  W --> A[E: run showcase catalog --json]
  A --> B{D: catalog readable?}
  B -- no --> F1[F: catalog-unreadable]
  B -- yes --> P[P: one demo scenario per component + gallery overview]
  P --> R[E: record each scenario in a PTY]
  R --> V{D: expectations visible and exit 0?}
  V -- no --> F3[F: recording-rejected]
  V -- yes --> T[P: trim leading blank frames]
  T --> G[E: agg converts cast to GIF]
  G --> H{D: conversion ok?}
  H -- no --> F4[F: conversion-failed]
  H -- yes --> S[P: size uniform and landscape]
  S --> J[E: promote docs/media atomically]
```

The site build adds, after capturing examples: `P: guides match catalog`, `P: media match catalog`, `E: tsc on examples`; each failure stops the build before export.

**Layers:** pure in `app/docs/src/domain/documentation/{gifs,reference}` and `showcase/src/tui/demo.state.ts`; effects in `app/docs/src/adapters/outbound/**` and the flows; the Showcase handler in `adapters/inbound/showcase.handlers.ts`. No FCIS exception.

**Lazy loading:** `showcase demo` follows ADR 0002: the manifest declares loaders; `DemoView` and `demoHandler` load only when the command runs. The Host is unchanged.

## Failure mapping

| Failure | CliError | Exit | Message / `--json` |
| :--- | :--- | :--- | :--- |
| `showcase demo` unknown name | `VALIDATION/UNKNOWN_COMPONENT` | 2 | `Componente desconhecido 'Nope'. Use um de: Stack, Row, …`; failure envelope with `details.components` |
| `showcase demo` without TUI | `VALIDATION/TUI_REQUIRED` | 2 | `showcase demo precisa de um terminal interativo.`; failure envelope |
| Guide missing or orphan (build) | — | 1 | names component or page and the Components folder |
| Table export unknown / no properties / missing description (build) | — | 1 | names package, type and properties |
| Example does not compile (build) | — | 1 | `tsc` diagnostics bounded, with the example file |
| GIF failures | unchanged (see ADR 0021) | | |

## Test strategy

- **Unit / property** (`app/docs`): `typeTableRows` (interface, generic, function → props, unknown, no properties, missing descriptions, defaults); `trimLeadingBlank` (+ `.pbt.test`: final screen unchanged, first event paints); `deriveGifScenarios` (argv `showcase demo`, overview walks all); `checkNamesMatch`.
- **Unit** (Showcase): `demoExitKey`; `DemoView` with `ink-testing-library` (renders only the named demo, `esc` exits 0, `q` types in `TextInput`); `demoHandler` errors; `index.test.ts` command set (seven commands) and `resolveMode`.
- **Integration** (`app/docs`): component markup tests for `ApiTypeTable`/`ComponentProps` against a fixture reference; build check adapters with temp dirs; one full `task docs:gifs` and `task docs:build`.
- **Gherkin** (`app/core/acceptance/features/vitrine-de-componentes.feature`, PT-BR): catalog shows `showcase demo Stack` (@REQ-SHOW-02); `showcase demo Nope --json` fails with `VALIDATION` and exit 2 (@REQ-SHOW-10); `showcase demo SelectList` with `CI=true` fails with `TUI_REQUIRED` (@REQ-SHOW-10).

## Risks / Trade-offs

- [The acceptance suite installs the published `@modular-cli/addon-showcase@dev`] → publish the Showcase through the development publishing flow before running acceptance, as for any example change.
- [TSDoc in English inside a PT-BR page] → user decision; the table header and the guide text are PT-BR, and the descriptions are short.
- [More GIF bytes: overview grows to every component] → measured in the PR; each file stays under the 500 KB hook limit, and the overview can lower its pause if needed.
- [Docs build gets slower by one `tsc` run] → only the examples folder, a few files.

## Migration Plan

Land in task order: Showcase command (publishable on its own), TSDoc, tables, GIF changes and regeneration, guides. The catalog `where` change updates the `showcase-catalog` capture expectations and the Gherkin step in the same commit. Rollback: revert; no data or contract migrates.
