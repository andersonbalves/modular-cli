# Design

## Context

After `workspace-foundation`, `app/api` is an independent pnpm project with empty `packages/sdk` and `packages/tui-components`, the oxc/Vitest/boundary gates, and `task dev:sync-api` to publish `-dev` prereleases to Verdaccio. `app/api/docs/adr/0001-package-boundaries.md` fixes what each package may contain and depend on: `sdk` is contract-only and pure, with runtime dependencies limited to `neverthrow`, `ts-pattern` and `@standard-schema/spec`; `tui-components` depends only on `sdk`, with `react` and `ink` as peers. Root ADRs 0001 (errors as values), 0002 (two-stage lazy loading), 0005 and 0006 (telemetry and trace propagation) shape the contracts. Motivation and scope: see proposal.md.

## Goals / Non-Goals

**Goals:**

- A contract an addon author can use and test with only `@modular-cli/sdk`, `@modular-cli/sdk/testing` and `@modular-cli/tui-components`.
- Everything in `sdk` is pure and deterministic; every effect is behind a port the engine implements later.
- The export surface is explicit, small and guarded against accidental change.

**Non-Goals:**

- Implementing any port for real (engine-host, auth-broker, observability).
- Hosting the manifest validator's results anywhere (the engine decides what to do with them).
- Acceptance (Gherkin) scenarios: the api project has no executable host to drive; see Test strategy.

## Decisions

### D1. Package layout

```
packages/sdk/src/
  domain/
    errors/        cli-error.ts, categories.ts, exit-codes.ts, error-codes.ts, envelope.ts
    manifest/      manifest.ts, command-definition.ts, namespace.ts, permissions.ts,
                   api-version.ts, validate-manifest.ts
    execution/     execution-env.ts, resolve-mode.ts
    ports/         addon-context.ts, config-port.ts, logger-port.ts, telemetry-port.ts, auth-port.ts
    decoding/      decode.ts            (Standard Schema -> Result)
    fp/            index.ts             (re-exports, D7)
  testing/         create-test-context.ts, run-command.ts, fakes/*.ts   (D9)
  index.ts         public entry (domain only)
  testing.ts       @modular-cli/sdk/testing
schemas/envelope.v1.json                exported as @modular-cli/sdk/schemas/envelope.v1.json

packages/tui-components/src/
  domain/
    theme/         tokens.ts, palettes.ts, resolve-tokens.ts
    keymap/        reserved-keys.ts, resolve-bindings.ts
    layout/        column-widths.ts, viewport-window.ts
  tui/
    providers/     ThemeProvider.tsx, KeymapProvider.tsx
    layout/ data-display/ inputs/   components (.tsx) + *.state.ts for stateful inputs
    boundary/      AddonErrorBoundary.tsx
    runtime/       mount-tui.ts, render-to-string.ts
  index.ts
```

`sdk` has no `application/`, `adapters/` or `bootstrap/`: it has no use cases and no effects. Ports live in `domain/ports/` because they are the contract itself, not adapters. Theme tokens, shortcut types and column-width computation move from the contract to `tui-components` (presentation, not contract).

### D2. `CliError` as a frozen record with factories

```ts
type CliErrorCategory = 'INTERNAL' | 'VALIDATION' | 'AUTH' | 'NOT_FOUND' | 'CONFLICT' | 'NETWORK' | 'CANCELLED';
interface CliError {
  readonly _tag: 'CliError';
  readonly category: CliErrorCategory;
  readonly code: Uppercase<string>;
  readonly message: string;
  readonly hint?: string;
  readonly recoverable: boolean;
  readonly details?: Readonly<Record<string, string | number | boolean>>;
  readonly cause?: unknown;
}
// cliError.validation(code, message, opts) ... cliError.internal(...), cliError.cancelled()
// isCliError(value), isValidErrorCode(code), exitCodeOf(error)
```

Factories return `Object.freeze`d records; `exitCodeOf` is a total function over the category. `Uppercase<string>` rejects lowercase literals at compile time; `isValidErrorCode` enforces the full pattern at runtime (REQ-ERR-03).

- *Alternative:* keep a class with a private constructor and an `exitCode` getter. Rejected: does not survive `structuredClone`/JSON into the outbox, invites `instanceof`, and goes against the data-first style of the FCIS skills.

### D3. Envelope v1 and helpers

`toEnvelope(outcome, source)` and `exitCodeOfOutcome(outcome)` are pure functions over `Result<HeadlessOutput, CliError>`. The engine only writes the returned value to stdout and exits with the code. `schemaVersion: 1` lets consumers detect future shapes without guessing. `details` values that are not string, number or boolean are dropped; `cause`, `recoverable` and stacks are never serialized (REQ-ERR-09).

The JSON Schema is hand-written in `schemas/envelope.v1.json` and kept honest by a property test that validates every generated envelope against it (dev dependency on a JSON Schema validator; not a runtime dependency).

- *Alternative:* generate the schema from TypeScript types. Rejected: TS 7 has no JS compiler API, and type-to-schema generators depend on it.

### D4. Manifest validation is hand-written and pure

`validateManifest(value: unknown): Result<AddonManifest, CliError>` collects every issue before failing (no short-circuit), so an author sees all problems at once. Checks run in a fixed order: shape → `apiVersion` → id → commands (paths, args, duplicates) → namespace → permissions. An unsupported `apiVersion` stops the pipeline early with its own code, because the remaining rules belong to a contract version the SDK does not know.

```mermaid
flowchart LR
  I[/unknown value/] --> P1[P: decode shape]
  P1 --> D1{is object with required fields?}
  D1 -- no --> F1[F: VALIDATION/INVALID_MANIFEST]
  D1 -- yes --> D2{apiVersion supported?}
  D2 -- no --> F2[F: VALIDATION/UNSUPPORTED_API_VERSION]
  D2 -- yes --> P2[P: check id, commands, args, duplicates]
  P2 --> P3[P: check namespace]
  P3 --> P4[P: check permissions, strip unknown fields]
  P4 --> D3{issues empty?}
  D3 -- no --> F3[F: first namespace code if only namespace issues, else INVALID_MANIFEST with all issues]
  D3 -- yes --> O[/Ok AddonManifest/]
```

Namespace failures use their own codes (`RESERVED_COMMAND_ROOT`, `COMMAND_OUTSIDE_NAMESPACE`) only when they are the sole issues; mixed failures report `INVALID_MANIFEST` with every issue listed in `details`/message.

- *Alternative:* a schema library (valibot, zod). Rejected: adds a runtime dependency forbidden by the package boundary ADR and couples addon authors to its version.

### D5. Command outcome to envelope and exit code

This is the flow the engine will run for every headless command; the pure part lives here, effects are the engine's (engine-host).

```mermaid
flowchart LR
  H[E: engine runs handler] --> R[/Result HeadlessOutput, CliError/]
  H -- throws/rejects --> F0[F: INTERNAL/UNEXPECTED_FAILURE]
  F0 --> R
  R --> D{ok?}
  D -- yes --> P1[P: success envelope, exit 0]
  D -- no --> P2[P: redact error, failure envelope with source]
  P2 --> P3[P: exitCodeOf category]
  P1 --> W[E: engine writes stdout / exits]
  P3 --> W
```

### D6. Ports

- `ConfigPort`: `getEnv`, `getCwd`, `getCliSettings(): PublicCliSettings` (`theme`, `telemetryEnabled`), `getAddonSettings<T>()`. The install policy, trusted registries and installed-addon list move to `module-api` (engine-host).
- `LoggerPort`: `debug|info|warn|error(message, meta?) => void`, `critical(...) => ResultAsync<void, CliError>`.
- `TelemetryPort`: `track`, `trackImmediate`, and
  ```ts
  span<T>(name: string,
          fn: (span: SpanHandle) => ResultAsync<T, CliError>,
          attributes?: TelemetryAttributes): ResultAsync<T, CliError>;
  interface SpanHandle { setAttribute(k: string, v: string | number | boolean): void; addEvent(name: string, attributes?: TelemetryAttributes): void }
  ```
  Ambient parenting (a nested `span` becomes a child) is the implementation's job: `AsyncLocalStorage` in the engine and in the testing kit. The callback form (not `startSpan`/`end`) guarantees every span ends and maps `Err` to error status in one place.
- `AuthPort`: `getSession`, `requireSession`, `withSession`, `fetch` as in REQ-PORT-07..09. `fetch` returns `Ok(Response)` for every HTTP status so addons decide what a 404 means; only transport and session failures are `Err`.

- *Alternative for spans:* expose OpenTelemetry's `Tracer`. Rejected: ties the public contract to the OTel API version and lets addons bypass the host pipeline (ADR 0005).

### D7. One `neverthrow` and `ts-pattern` through the SDK

`sdk` re-exports `Result`, `ResultAsync`, `ok`, `err`, `okAsync`, `errAsync`, `safeTry`, `fromPromise`, `fromThrowable`, `match` and `P`, pinned to exact versions. Addon authors import them from the SDK, so at runtime the single SDK instance provided by the host (ADR 0002) also provides the single `neverthrow`, and `Result` values crossing addon/host boundaries are the same implementation.

### D8. Language of user-facing text

Messages and hints are PT-BR string literals next to their codes in `error-codes.ts`. `code` is the contract; text is not. A future i18n layer can map `code` + `details` to localized text without changing the contract, which is why `details` carries the variable parts (e.g. `missing`, `received`).

### D9. Testing kit

`@modular-cli/sdk/testing` is a set of in-memory port implementations (fakes) plus `createTestContext` and `runCommand`. Fakes use counters for span ids and an injectable clock defaulting to a fixed epoch (REQ-TKIT-07). `runCommand` mirrors the host safety net: it wraps `loadHeadless` and the handler, turning throws and rejections into `INTERNAL/UNEXPECTED_FAILURE`. The kit uses `node:async_hooks` `AsyncLocalStorage` for span parenting; it does no I/O.

### D10. tui-components: pure core, Ink shell

Token resolution, keymap binding resolution and conflict detection, column widths and viewport windows are pure functions in `domain/`, property-tested. Components read tokens from `ThemeProvider` and never hard-code colors. Color support is decided once in `runtime/mount-tui.ts` (reads `NO_COLOR` and the stream's color depth) and passed down as data, so components stay deterministic in tests. Keymap conflicts are reported through an `onConflict` callback the host supplies (the engine logs them in development). Stateful inputs keep transitions in `*.state.ts` reducers.

### D11. Export surface snapshot gate

A `surface` test builds declarations with `tsc --declaration --emitDeclarationOnly` into a temp directory and snapshots the concatenated `.d.ts` of each entry point plus the runtime export names. Any change to the public surface fails the test until the snapshot is updated in the same commit, making contract changes visible in review (ADR 0007). Runs in pre-push with the test suite.

## Failure mapping

| Failure | Category / code | Exit | PT-BR message (hint) | `--json` |
| :--- | :--- | :--- | :--- | :--- |
| Manifest shape or field invalid | VALIDATION / INVALID_MANIFEST | 2 | `Manifesto do addon inválido: <issues>` (`Corrija o manifesto e publique uma nova versão.`) | `error.details.addon` |
| Unknown `apiVersion` | VALIDATION / UNSUPPORTED_API_VERSION | 2 | `O addon usa a versão de contrato <n>, não suportada por esta CLI.` (`Atualize a CLI ou instale uma versão compatível do addon.`) | `details.received`, `details.supported` |
| Reserved command root | VALIDATION / RESERVED_COMMAND_ROOT | 2 | `O comando "<path>" usa um nome reservado da CLI.` | `details.path` |
| Command outside namespace | VALIDATION / COMMAND_OUTSIDE_NAMESPACE | 2 | `O comando "<path>" está fora do prefixo "<prefix>" do addon.` | `details.path`, `details.prefix` |
| Input fails schema | VALIDATION / SCHEMA_VALIDATION_FAILED | 2 | `<path>: <issue>; ...` (`Verifique os parâmetros informados ou execute com --help.`) | issues in message |
| `auth` not granted | AUTH / CAPABILITY_DENIED | 3 | `O addon não tem permissão para usar a sessão do usuário.` (`Declare "permissions.auth" no manifesto e obtenha a concessão do usuário.`) | — |
| No session | AUTH / NO_SESSION | 3 | `Nenhuma sessão ativa.` (`Execute modular-cli login.`) | — |
| Missing scopes | AUTH / INSUFFICIENT_SCOPES | 3 | `A sessão não tem os escopos necessários: <scopes>.` | `details.missing` |
| Session cannot be refreshed | AUTH / SESSION_EXPIRED | 3 | `A sessão expirou.` (`Execute modular-cli login.`) | — |
| Transport failure in `auth.fetch` | NETWORK / REQUEST_FAILED | 6 | `Falha de comunicação com <host>.` (`Verifique sua conexão ou VPN.`) | `details.host` |
| User cancelled | CANCELLED / OPERATION_CANCELLED | 130 | `Operação cancelada pelo usuário.` | — |
| Handler/view throws or rejects | INTERNAL / UNEXPECTED_FAILURE | 1 | `Erro inesperado em <source>.` (`Execute novamente com --verbose e reporte o problema.`) | no cause, no stack |
| Async schema in sync decoder | INTERNAL / ASYNC_SCHEMA_IN_SYNC_PARSE | 1 | `Esquema assíncrono usado em validação síncrona.` | — |
| Validator throws | INTERNAL / SCHEMA_VALIDATOR_CRASHED | 1 | `Falha inesperada do validador.` | no cause |

## Lazy-loading impact

- Stage 1 (boot, every run): the engine imports `@modular-cli/sdk` main entry to validate manifests and resolve modes. It must stay small: no `react`, `ink`, testing code or JSON Schema at runtime. A test asserts the main entry's import graph contains only `sdk` files and its three runtime dependencies.
- Stage 2 (on demand): `@modular-cli/tui-components` loads only when the resolved mode is `tui` or a module renders a static table; `sdk/testing` is never loaded by the host.
- The JSON Schema is a static file in the package exports, read by consumers, never imported by the engine.

## Test strategy

- **Unit (Vitest):** factories, guards, every validator rule, namespace rules, resolve-mode helpers, envelope building, decode issue formatting, token/keymap resolution, each fake port.
- **Property (fast-check):** validator never throws and is idempotent on its own output; id pattern acceptance; `exitCodeOf` total and non-zero; envelope validates against the JSON Schema and round-trips JSON; redaction drops `cause` and non-primitive details; resolve-mode never returns `tui` when TUI cannot open; column widths never exceed terminal width; viewport always contains the cursor; every token resolves in every palette.
- **Component (ink-testing-library):** each component renders, input reducers drive `SelectList`/`MultiSelectList`/`TextInput`, `ctrl+c` triggers abort and `CANCELLED`, error boundary catches a throwing view, `NO_COLOR` output has no ANSI codes.
- **Surface snapshot:** D11.
- **Contract smoke (integration, Verdaccio):** after `task dev:sync-api`, a scripted temp project installs `@modular-cli/sdk@dev` and `@modular-cli/tui-components@dev` from the registry, type-checks and tests a minimal addon using only the public entry points and the testing kit.
- **Gherkin:** none in this change. The api project has no executable host; scenarios that observe stdout, the envelope and exit codes (`@REQ-ERR-08`, `@REQ-ERR-09`, `@REQ-ADDON-03`) are written in `app/core/acceptance` by `engine-host`, which is the first change able to run them. This is the only deviation from the acceptance rule and is recorded here deliberately.

## FCIS exceptions

- `src/testing/` sits outside the standard layers: it is a published entry point of in-memory port fakes, has no I/O, and uses `AsyncLocalStorage` only for span parenting.
- `tui/runtime/mount-tui.ts` reads `NO_COLOR` and the terminal's color depth: it is the package's only shell, and passes the result to the pure core as data.
- `sdk` re-exports third-party libraries (D7) to guarantee a single instance; this is part of the contract by design.

## Risks / Trade-offs

- [Re-exporting `neverthrow`/`ts-pattern` ties their major versions to the SDK's] → pin exact versions; a major bump of either is an SDK major with an `apiVersion` assessment.
- [The span API is defined before the real pipeline exists (observability)] → keep it to `span`, `setAttribute`, `addEvent`; the testing kit exercises it so the shape is validated by use; any change before the first stable release stays in `0.x`.
- [Hand-written validator drifts from the TypeScript types] → property tests generate manifests from the same arbitraries used for type-level fixtures; a type-level test asserts the validator's output type equals `AddonManifest`.
- [Hand-written JSON Schema drifts from `toEnvelope`] → property test validates every generated envelope against the schema.
- [TS 7 declaration emit differs between patch versions and churns the surface snapshot] → pin the TypeScript version in the api project; snapshot normalizes whitespace and ordering.
- [Ink/React peer ranges conflict with the engine's versions] → peer ranges follow the versions the engine pins; the contract smoke installs both against the registry.
- [PT-BR-only messages limit non-Brazilian users] → codes are the contract and `details` carries variables, so i18n can be added without breaking addons.

## Migration Plan

No previous contract exists. Publish `0.1.0-dev.*` through `task dev:sync-api` during implementation; the first stable `0.1.0` is published when `engine-host` proves the contract end to end. Rollback is republishing the previous `-dev` version under the `dev` tag.
