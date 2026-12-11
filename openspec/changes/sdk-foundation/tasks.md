# Tasks

All tasks are in `app/api`. Each task starts with the failing test it names (Red), then the code (Green), then refactor with the suite green.

## 1. Package skeleton and gates

- [ ] 1.1 Create the `sdk` layout (D1) with `index.ts`, `testing.ts`, `schemas/` and the `exports` map (`.`, `./testing`, `./schemas/envelope.v1.json`); exact-pinned dependencies `neverthrow`, `ts-pattern`, `@standard-schema/spec`; first failing test: importing `@modular-cli/sdk` and `@modular-cli/sdk/testing` by package name resolves both entries
- [ ] 1.2 REQ-TKIT-01, lazy-loading impact: write the failing import-graph test (main entry reaches only `sdk` files and its three dependencies; no `testing/`, `react`, `ink`, `.json`), then keep it green for the rest of the change
- [ ] 1.3 D11: write the surface snapshot test (declarations via `tsc --emitDeclarationOnly` to a temp dir + runtime export names per entry point) with an initially empty surface; wire it into `test` so pre-push runs it

## 2. Error model (core first)

- [ ] 2.1 REQ-ERR-01/04: failing tests for factories (frozen record, `_tag`, defaults), `isCliError` across a second copy of the module (load the built file twice under different paths), `INTERNAL` forced non-recoverable; implement `domain/errors/cli-error.ts` and `categories.ts`
- [ ] 2.2 REQ-ERR-02: failing property test `exitCodeOf` total, equals the category table and never 0; implement `exit-codes.ts`
- [ ] 2.3 REQ-ERR-03: failing type-level test (`'not-found'` rejected via `@ts-expect-error`) and property test for `isValidErrorCode`; implement
- [ ] 2.4 REQ-ERR-05/06: failing test listing the exported catalog (code, category, PT-BR message, hint) against the design's failure mapping table; implement `error-codes.ts`
- [ ] 2.5 REQ-ERR-07: failing unit tests (issue formatting with paths, async schema in sync decoder, throwing and rejecting validators) and property test (never throws for arbitrary inputs and validator behaviors); implement `domain/decoding/decode.ts`
- [ ] 2.6 REQ-ERR-08/09: write `schemas/envelope.v1.json`; failing tests for success/failure envelopes with `source`, redaction of `cause`/`recoverable`/non-primitive details, and the property test validating generated envelopes against the schema and JSON round-trip; implement `envelope.ts` (`toEnvelope`, `exitCodeOfOutcome`)

## 3. Addon contract

- [ ] 3.1 D7: failing test that every re-exported `fp` symbol is the same reference as the dependency's export; implement `domain/fp/index.ts`
- [ ] 3.2 REQ-ADDON-01/03: failing tests for valid manifest, missing/wrong fields reported together, non-object and circular inputs, `apiVersion` 2 and missing; property test (never throws; idempotent on its own output); implement shape and `apiVersion` steps of `validate-manifest.ts` and `api-version.ts`
- [ ] 3.3 REQ-ADDON-02: failing property test for the id pattern and length; implement
- [ ] 3.4 REQ-ADDON-04/05: failing tests for path segments, duplicate paths, non-last variadic, and a manifest module whose loaders are spies never called during validation; implement `command-definition.ts` and the command step
- [ ] 3.5 REQ-ADDON-07: failing tests for reserved roots, root outside prefix, governed group with owned noun, mixed issues reported as `INVALID_MANIFEST`; implement `namespace.ts` and the namespace step
- [ ] 3.6 REQ-ADDON-08: failing tests for invalid env names and stripped `trustTier`; implement `permissions.ts` (declared vs `GrantedPermissions`)
- [ ] 3.7 REQ-ADDON-06: failing unit tests per helper and property test (never `tui` when TUI cannot open); implement `domain/execution/`
- [ ] 3.8 Type-level test that the validator's output type equals `AddonManifest` and `defineAddon`/`defineCommand` preserve literal types

## 4. Ports

- [ ] 4.1 REQ-PORT-01..09: write the port interfaces in `domain/ports/` (D6) with type-level tests: `AddonContext` exposes exactly the listed members; `AuthSession` has only `userId`, `userName`, `scopes`; `PublicCliSettings` has only `theme`, `telemetryEnabled`; `span` returns `fn`'s `ResultAsync` type unchanged
- [ ] 4.2 REQ-PORT-01: extend the surface snapshot assertion so no installed-addon list, trusted-registry or install-policy type is exported

## 5. Testing kit

- [ ] 5.1 REQ-TKIT-02/03: failing tests for defaults, `session: null`, `grantedPermissions: { auth: false }`, scopes; implement fakes for config, auth (session/grant logic per REQ-PORT-02, 08) and `createTestContext`
- [ ] 5.2 REQ-TKIT-04 / REQ-PORT-09: failing tests for stubbed response recorded with URL and method, 404 returned as `Ok`, transport failure, and no-handler default `NETWORK/REQUEST_FAILED`; implement the HTTP stub in the auth fake
- [ ] 5.3 REQ-TKIT-05 / REQ-PORT-04..06: failing tests for log and event captures, span pass-through, error status with category/code, nested spans parented via `AsyncLocalStorage`; implement logger and telemetry fakes
- [ ] 5.4 REQ-TKIT-06: failing tests for a successful command, a handler returning `Err`, a throwing handler and a rejecting `loadHeadless`; implement `runCommand`
- [ ] 5.5 REQ-TKIT-07: failing test running the same command twice and comparing captures; implement counter ids and the injectable clock

## 6. tui-components

- [ ] 6.1 REQ-TUI-01: create the package with `react`/`ink` as peers and dev dependencies only; failing manifest test asserting they are absent from `dependencies`
- [ ] 6.2 REQ-TUI-02/03: failing unit and property tests for token resolution (every token in `dark`/`light`, unknown theme falls back to `dark`, no-color mode yields no color); implement `domain/theme/`
- [ ] 6.3 REQ-TUI-05: failing property tests for `column-widths` (never exceeds width) and `viewport-window` (cursor always visible); implement `domain/layout/`
- [ ] 6.4 REQ-TUI-04: failing tests for reserved-key resolution and conflict reporting (addon id + key via `onConflict`); implement `domain/keymap/`, `KeymapProvider` and the cancelable action hook (abort signal + `CANCELLED/OPERATION_CANCELLED`) with ink-testing-library tests for `ctrl+c`
- [ ] 6.5 REQ-TUI-05: component tests first, then layout and data-display components reading tokens from `ThemeProvider`; `DataTable` render test at several widths
- [ ] 6.6 REQ-TUI-05: reducer tests in `*.state.ts` first, then `SelectList`, `MultiSelectList`, `TextInput` with keyboard-driven component tests
- [ ] 6.7 REQ-TUI-06: failing test with a view that throws during render (panel shows addon id; host callback receives `INTERNAL/UNEXPECTED_FAILURE`); implement `AddonErrorBoundary`
- [ ] 6.8 REQ-TUI-07 / REQ-TUI-03: failing tests for `mountTui` resolving with the view's exit code and restoring the terminal, `renderToString` leaving no running instance, and `NO_COLOR=1` output without ANSI codes; implement `tui/runtime/`
- [ ] 6.9 Add the `tui-components` surface snapshot (D11)

## 7. Integration

- [ ] 7.1 Contract smoke: script that, after `task dev:sync-api`, creates a temp project outside the repository, installs `@modular-cli/sdk@dev` and `@modular-cli/tui-components@dev` from Verdaccio, and type-checks and tests a minimal addon (one headless command with `resolveMode`, one span, one `auth.fetch` stub, one TUI view rendered with `renderToString`); verify it passes and fails when a public export is removed

## 8. Documentation, ADRs and roadmap

- [ ] 8.1 Write `README.md` (PT-BR) for `sdk` and `tui-components` with an addon example using only public entry points and the testing kit; verify the example compiles in the contract smoke
- [ ] 8.2 Update `GLOSSARY.md` (*Error category*, *JSON envelope*, *Span*, *Token store*) and check that root ADR 0001 matches the exit code table and catalog; verify `docs/adr/README.md` lists ADR 0008
- [ ] 8.3 Update `ROADMAP.md`: `sdk-foundation` status

## 9. Gates

- [ ] 9.1 In `app/api`, run `task check` (format:check, lint, typecheck, boundaries, check-project-refs, test:coverage with surface snapshots) and the contract smoke; record the exact commands and results in this change

## Workflow follow-up

- Run `openspec validate sdk-foundation --strict` before applying.
- Archive after implementation and verification, merging `addon-contract`, `error-model`, `addon-ports`, `addon-testing-kit` and `tui-components` into `openspec/specs/`.
