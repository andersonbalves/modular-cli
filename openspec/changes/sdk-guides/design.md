# Design

## Context

See proposal.md for motivation. This change builds on `component-guides`, which adds generated type tables (`<ApiTypeTable>`, `typeTableRows`), a name-matching completeness check (`checkNamesMatch`) and compiled examples (`app/docs/examples/` type-checked in the isolated workspace). Current constraints:

- The capture planner accepts only commands in a fixed table (ADR 0019) and limits `argv` to 3 items; `showcase blocks --kind table` has 4 and `showcase errors --category not-found --json` has 5.
- The block vocabulary (`BLOCK_KINDS`) and error categories (`ERROR_CATEGORIES`, from `EXIT_CODES`) are runtime constants of the SDK; their TypeDoc form is a type, not a list.
- The Showcase covers 6 of the 7 categories (`CANCELLED` comes from the Host on interruption).

## Goals / Non-Goals

**Goals:** guides by area, not by symbol (the generated reference keeps one page per export); the page sets for ports, block kinds and categories follow the SDK, failing the build on drift; every example compiles; every output shown is captured.

**Non-Goals:** documenting `module-api`; a page per helper function; teaching functional programming in general beyond what an Addon needs.

## Decisions

**1. Navigation.** Under `content/docs/addons/`: `sdk/` (index, `addon`, `comandos`, `handlers`, `telas`, `portas/{ui,auth,config,logger,telemetry}`, `erros`, `result`, `decodificacao`, `testes`), `respostas/` (index, `dados`, `blocos/<kind>`, `erros/<categoria-em-kebab>`, `envelopes`, `codigos-de-saida`), `programacao-funcional/` (index "por quê", then one page per practice). `meta.json` orders them after `componentes` (the Componentes TUI group from `component-guides`). Alternative: one long page per group; rejected because search and the table of contents work per page.

**2. Vocabulary from the built SDK.** An outbound adapter imports the snapshot's built `@modular-cli/sdk` (`dist/index.js`, by file URL, inside the isolated workspace) and reads `BLOCK_KINDS` and `ERROR_CATEGORIES`; ports come from the properties of `AddonContext` in the TypeDoc model (pure). The checks reuse `checkNamesMatch` with kebab names (`keyValue` → `key-value`, `NOT_FOUND` → `not-found`). Alternative: parse the TypeDoc union of `BlockKind`; rejected because `CliErrorCategory` is `keyof typeof EXIT_CODES`, which TypeDoc does not expand into literals.

**3. Captures.** The planner's fixed table gains rows generated in code from two reviewed lists (block kinds, Showcase categories with their exit codes and anchor text): `showcase blocks --kind <kind>` (static, exit 0), `showcase errors --category <category>` and the same with `--json` (static, stderr or stdout, exit code per category). `argv` max rises from 3 to 5. Scenarios live in `app/docs/scenarios/respostas.yaml`. The rows stay a fixed, code-reviewed list as ADR 0019 requires; generating them from the lists is not a pattern match on user input. Pages use the existing `<Terminal id>`.

**4. Examples.** Every guide example is a file under `app/docs/examples/sdk/` or `examples/fp/`, compiled by the `component-guides` step and shown with `<ExampleCode>`. FP anti-patterns are shown as text only (they are what the page tells you not to do) and marked as such; they are not compiled.

**5. FP content.** "Por quê" ties each reason to an observable property of this CLI: errors as values give categories and exit codes without try/catch (ADR 0001); a pure core keeps handlers testable with `createTestContext` and replayable (ADR 0011, flow replay); ports keep effects in the Host, which owns telemetry, auth and presentation (ADR 0005, 0016); single instances of `neverthrow` and `ts-pattern` through the SDK (ADR 0002). Practices: return `Result`; chain with `andThen`/`map`/`safeTry`; wrap promises with `fromPromise`/`ResultAsync`; decode with `decode` at the edge; keep data `readonly`; branch with `match(...).exhaustive()`; effects only through ports; test the pure part without mocks and the handler with `runCommand`.

**6. Tutorials.** `blocos.mdx` keeps one handler end to end and links to each block page; the "Falhas esperadas são valores" section shrinks to a sentence and links to Programação funcional and Respostas › erros. `testes.mdx` links the testing kit guide for the API and keeps the walkthrough.

**Build pipeline additions** (in `capture-examples.flow.ts`, after the `component-guides` checks):

```mermaid
flowchart TD
  A[E: import built SDK in workspace] --> B[P: block kinds, categories]
  M[P: ports from AddonContext in the reference] --> C
  B --> C{D: pages match vocabulary?}
  C -- no --> F1[F: missing or orphan page, exit 1]
  C -- yes --> D[E: compile examples/sdk and examples/fp]
  D --> E{D: compiles?}
  E -- no --> F2[F: example does not compile, exit 1]
  E -- yes --> G[E: export site]
```

**Layers:** pure in `app/docs/src/domain/documentation/{capture,reference}`; the SDK import and file listing in `adapters/outbound/reference/`; the flow orchestrates. No FCIS exception. No runtime or lazy-loading impact on the CLI.

## Failure mapping

| Failure (build) | Exit | Message |
| :--- | :--- | :--- |
| Block kind, category or port without page / orphan page | 1 | names the kind, category or port, or the page, and the folder |
| Built SDK cannot be imported | 1 | names the file and asks to run `task docs:build` again |
| Example does not compile | 1 | bounded `tsc` diagnostics with the file |
| Capture differs (new scenarios) | 1 | names the scenario and `task docs:verify` (unchanged) |

## Test strategy

- Unit: planner accepts each new row and rejects a fifth `argv` that is not in the table, an unknown kind or category, and a wrong exit code (`scenario.test.ts`); kebab mapping and vocabulary matching; ports from a fixture `AddonContext`.
- Integration: the SDK vocabulary adapter against a temp built module; capture of the new scenarios through `task docs:capture`.
- No Gherkin: no CLI behavior changes.

## Risks / Trade-offs

- [More captures make the docs build and the pre-push verify slower: about 20 static runs] → static scenarios take well under a second each; measure and record in the PR.
- [Guides drift from the code in prose] → tables, examples and outputs are generated, compiled or captured; only prose can drift.
- [Depends on `component-guides`] → apply after it; the tasks reuse its components without redefining them.

## Migration Plan

Apply after `component-guides` is merged. Rollback by reverting; nothing migrates.
