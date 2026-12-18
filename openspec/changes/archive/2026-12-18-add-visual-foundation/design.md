# Design

## Context

Today `HeadlessOutput` is `{ data, message?, table? }`; `cli/src/domain/render-human.ts` renders it as plain text, and failures as `✖ [CATEGORY] message` plus `Dica:`. `tui-components` owns tokens, palettes, `tableLines`, `treeLines` and the `Spinner` frames, but its package entry imports Ink and React, and the Host must not load them for headless commands (REQ-CMD-10). `AddonContext` is one type for headless and TUI. `loadHeadless` is mandatory. See proposal.md for motivation.

Constraints: the project is not productive, so contracts may break without a compatibility layer; Addons are in-process Node code, so the Host cannot technically stop a `process.stdout.write`, only detect it in conformance; core code is deterministic, so clock and timers are injected.

## Goals / Non-Goals

**Goals:**
- One source of truth for tokens, symbols, sanitization and layout functions, usable without React or Ink.
- A closed block vocabulary rendered by the Host, so headless identity holds by construction.
- Progress and spinner for headless commands behind a Host-owned port that adapts to TTY, CI, `--verbose` and `--json`.
- `ProgressBar` and `TaskList` for the TUI, textually equal to the headless rendering.

**Non-Goals:**
- Restricting what a TUI view renders. The Addon keeps full control of its view; identity there comes from components and tokens, with an optional lint rule.
- A way to extend the vocabulary from an Addon. New block kinds are added in the Host through the contract.
- Streaming output, multi-bar progress, localization of labels.

## Decisions

### D1. A pure `@modular-cli/ui-core` package in `app/api`

Contents (all in `src/domain/`, no I/O, no `node:` imports, no `react`, no `ink`): `THEME_TOKENS`, palettes and `resolveToken`; `colorEnabledFor`; status kinds with symbol and label; `sanitize`; `wrapText`; `columnWidths` and `truncate`; `tableLines`; `treeLines`; `viewportWindow`; `progressLine` and the progress reducer; spinner frames; and `renderBlocks`, the pure blocks-to-lines renderer that takes a `Paint` callback for color. `tui-components` re-exports what its public entry already exposes (no breaking change for imports) and depends on `ui-core` as a regular dependency. `cli` depends on it for the renderer and supplies the ANSI `Paint`; the SDK **testing entry** (never the main entry) depends on it so that `renderBlocks` in the testing kit produces exactly the text the Host writes, without color. Addons never declare it; it is not a peer.

Alternatives: (a) keep the code in `tui-components` behind a subpath such as `tui-components/text` — rejected: the package still declares React and Ink peers, the Host would depend on the design system's package, and a stray top-level import could regress REQ-CMD-10; (b) put it in `sdk` — rejected: `sdk` is the contract every Addon downloads and tokens are not contract; (c) duplicate in `cli` with a parity test — rejected: constants are cheap to copy but the layout algorithms are not.

### D2. Blocks are presentation; `data` is the contract

```ts
type Block =
  | { kind: "status"; level: "success" | "error" | "warning" | "info"; text: string }
  | { kind: "text"; text: string; tone?: "primary" | "secondary" | "muted" }
  | { kind: "table"; columns: Column[]; rows: Row[] }
  | { kind: "tree"; nodes: TreeNode[] }
  | { kind: "keyValue"; entries: { key: string; value: string }[] }
  | { kind: "section"; title: string; blocks: Block[] }
  | { kind: "list"; items: string[]; ordered?: boolean }
  | { kind: "code"; text: string; language?: string };

interface HeadlessOutput { data: JsonValue; blocks?: readonly Block[] }
```

Blocks are never serialized into the JSON envelope: `--json` writes `data` exactly as today (REQ-CMD-07). When `blocks` is absent, human output falls back to `JSON.stringify(data)` as today. `message` and `table` are removed. Nesting is only through `section`, to a depth limit.

Alternatives: free ANSI strings (no control, no `NO_COLOR`, injection), a markdown string (a renderer with an open grammar, ambiguous widths), a JSX-like tree for headless (would pull React back in).

### D3. Sanitization and failures format

`sanitize` removes C0 and C1 control characters except newline and tab, and whole ANSI escape sequences (CSI, OSC, DCS, APC), from every Addon string at render time. `data` is not sanitized; JSON string escaping already makes it inert. Failures keep today's `✖ [CATEGORY] message` / `Dica:` format (scripts and the acceptance features read it); `status` blocks use the `StatusAlert` form `✖ Erro: text`. Widths are measured in code points, as `tableLines` does today; East Asian wide characters are a known limitation.

### D4. The `ui` port

```ts
interface UiPort {
  spinner(label: string): SpinnerHandle;      // update(label), succeed(text?), fail(text?), stop()
  progress(options: { total: number; label?: string }): ProgressHandle; // advance(n?), set(value, label?), done(), fail()
}
interface HeadlessContext extends AddonContext { readonly ui: UiPort }
```

Behavior is decided once from facts the shell reads (`stderrIsTty`, `ci`, `verbose`, `noColor`, width):

| Situation | Spinner and progress |
|---|---|
| stderr TTY, not CI | Animated single line on stderr, cursor hidden while active, line cleared on end |
| Not TTY or CI, `--verbose` | One line per start, end and each 10% (progress) |
| Not TTY or CI, no `--verbose` | Silent |
| `--json` | stdout untouched; stderr follows the rows above |

`ui` methods never throw and never return a `Result`: a handle misuse (advance after `done`, `total <= 0`, value out of range) is clamped and logged at debug level. A handle still open when the handler returns is closed by the Host. Cancellation clears the line and restores the cursor. Redraws are throttled (spinner 80 ms as the Ink component, progress at most 10 per second) with an injected clock and timer. The logger's `--verbose` lines and the `ui` lines share one stderr coordinator in `cli`, which clears the active line before writing and redraws after, so they never interleave.

Alternatives: a `ui.write(blocks)` for ad hoc output mid-run (deferred: output is the handler's result); a React-like declarative progress for headless (rejected, D2).

### D5. Two contexts

`AddonContext` stays what a TUI view receives. The engine builds a `HeadlessContext` for `loadHeadless` handlers from a `ui` provider injected by the composition root as a deferred provider (ADR 0011): the adapter loads on first use of `ctx.ui`. `engine` depends only on the `UiPort` type from the SDK, never on `ui-core`.

### D6. TUI-only commands

`loadHeadless` is optional. `resolveMode` on a command without it resolves to `tui` when `canOpenTui` and otherwise to a usage failure (`--no-tui`, `--json`, no TTY or CI). Help marks such commands as interactive.

### D7. TUI components

`ProgressBar` (determinate, and indeterminate when `total` is absent) and `TaskList` (`pending`, `running`, `done`, `failed`, `skipped`) take their text from `progressLine` and the status symbols and use semantic tokens only. Existing components switch their imports to `ui-core` with no change in output.

### D8. Making the identity the easy path

- `verifyAddon` gains a check that runs the headless handler with `process.stdout.write` and `console.*` instrumented and reports any write as a violation; absent evidence stays `missing` as today. The testing kit gets a fake `ui` that records events and a `renderBlocks` helper for snapshots.
- The scaffold emits blocks and `ui`, and an oxlint configuration that forbids `console` and direct `process.stdout` use in `src/adapters/inbound`, and raw color literals in `src/tui`.
- The `modular-cli-addon` skill and the docs describe the vocabulary and when to use `ui`.

### D9. Parity as evidence

The same fixtures (table, tree, status, progress at several widths) render through the Ink components with `renderToString` and through the Host renderer; the text without ANSI must be equal. This test lives in `cli` (which may depend on both) and runs in the core project's suite.

## Flow-First FCIS design

### Pipeline: presenting a headless result

```mermaid
flowchart TD
    A["E: run headless handler (HeadlessContext)"] --> B{"D: handler outcome"}
    B -->|Err| FE["P: render failure (existing format)"]
    B -->|Ok| C["P: validate blocks (shape, depth, kinds)"]
    C -->|invalid| F["F: INTERNAL/INVALID_ADDON_OUTPUT"]
    C -->|valid| D{"D: --json?"}
    D -->|yes| J["P: toEnvelope(data)"]
    D -->|no| S["P: sanitize strings"]
    S --> R["P: render blocks (theme, width, color)"]
    J --> W["E: write stdout"]
    R --> W
    FE --> WE["E: write stderr"]
    F --> WE
```

### Pipeline: progress handle

```mermaid
flowchart TD
    A["E: handler calls ui.progress / handle.advance"] --> B["P: reduce(state, event) clamp and monotonic"]
    B --> C{"D: output mode (tty, ci, verbose)"}
    C -->|animated| D["P: progressLine + frame"]
    C -->|milestones| M["P: line at 10% steps"]
    C -->|silent| N["no output"]
    D --> E["E: coordinator writes stderr (throttled)"]
    M --> E
    E -->|write error| X["F: ignored, never changes the outcome"]
    A -->|handler returns or cancels| Z["E: close handles, clear line, restore cursor"]
```

### Inputs, outputs and placement

| Piece | Package and layer | Kind |
|---|---|---|
| Tokens, palettes, symbols, `sanitize`, `tableLines`, `treeLines`, `progressLine`, spinner frames | `ui-core/src/domain` | P |
| `Block`, `HeadlessOutput`, `UiPort`, `HeadlessContext`, block decoder | `sdk/src/domain` | P (types and pure helpers) |
| `renderBlocks` (blocks to lines), progress reducer | `ui-core/src/domain` | P |
| `renderOutcome`, ANSI `Paint`, output-mode decision | `cli/src/domain` | P |
| stderr coordinator, `ui` adapter (timers, cursor, TTY facts) | `cli/src/adapters/outbound/ui` | E |
| Context assembly with deferred `ui` provider | `engine/src/application`, `cli/src/bootstrap` | E |
| `ProgressBar`, `TaskList` | `tui-components/src/tui` | E (React) |

### Failure mapping

| Failure | CliError | Exit | Human message | `--json` |
|---|---|---|---|---|
| Handler returns invalid blocks | `INTERNAL/INVALID_ADDON_OUTPUT` (new) | 1 | `O addon <id> devolveu uma saída inválida.` plus the first issue in `--verbose` | failure envelope |
| TUI-only command without interactive terminal | `VALIDATION/TUI_REQUIRED` (new) | 2 | `Este comando requer um terminal interativo.` hint: remove `--no-tui` or use a TTY | failure envelope |
| `ui` misuse, stderr write error, unknown theme | none | unchanged | none (debug log) | unchanged |
| Cancellation while a handle is open | existing `CANCELLED/OPERATION_CANCELLED` | 130 | line cleared first | existing |

New codes are added to the SDK catalog (REQ-ERR-05) with their specs.

### Lazy loading

Boot is unchanged: `ui-core` loads only when the first human output is rendered (the renderer is already loaded for that), the `ui` adapter only on first `ctx.ui` access, `ProgressBar` and `TaskList` only with the TUI. The module-load gate gains cases: a headless command using blocks and `ui` loads no `react` and no `ink`.

### Dependency rules and exceptions

New edges: `tui-components -> ui-core`, `cli -> ui-core`, `sdk -> ui-core` (testing entry only; the main entry import graph stays free of it, checked by a gate test); Addons and `engine` never. `ui-core` has only a `domain/` layer and no application or adapters, like `sdk` and `module-api`; purity guards (REQ-GATE-07) apply to all of it. No other exception to FCIS is requested. The failure format difference in D3 is intentional and recorded here.

### Test strategy

- Unit twins for every `ui-core` file and every new SDK, `cli` and component file.
- Property tests (`.pbt.test`): no table, tree, block or progress line exceeds the width; `progressLine` is monotonic in value; `sanitize` is idempotent and its output holds no ESC or forbidden control; the progress reducer keeps `0 <= value <= total` and `done` is terminal.
- Integration (`.int.test`): the `ui` adapter with a fake TTY stderr, fake clock and timers (animated, milestones, silent, `--json`, cancellation, logger interleaving); the module-load gate cases; parity (D9).
- Contract (`.contract.test`): `verifyAddon` on the migrated example Addons, and a violating fixture that writes to `process.stdout`.
- PT-BR Gherkin scenarios tagged `@REQ-PRES-NN` and `@REQ-VIS-NN` against the built CLI (human, `--json`, `NO_COLOR`, non-TTY).

## Risks / Trade-offs

- [The eight block kinds miss a real need] -> migrating the six existing headless commands is the check; kinds are added in the Host, never by Addons.
- [Wide characters misalign tables] -> documented limitation, covered by a property test over code points; revisit with East Asian width later.
- [An Addon bypasses the Host with `process.stdout.write`] -> detected by `verifyAddon` and lint, not preventable in-process; accepted.
- [`ui` and logger output interleave] -> single stderr coordinator, tested.
- [Publishing order breaks the registry flow] -> `ui-core` is published before `tui-components` and `sdk` consumers in `publish:dev`; covered by the isolation check.
- [Migration touches modules and examples at once] -> one commit per package, api first (sdk, ui-core, tui-components), then core, then examples.

## Migration Plan

Order follows the project dependency order: `app/api` (ui-core, sdk, tui-components), publish with `task dev:sync-api`, then `app/core` (renderer, adapter, engine context, modules), then `app/addons-examples`. There is no deployed consumer, so rollback is reverting the change; no compatibility layer or deprecation period is kept.

## Open Questions

- Whether `TaskList` also gets a headless block (`tasks`) in a later change; not needed for this one.
- Whether `ui.progress` should accept a byte formatter option; deferrable, the label carries units today.
