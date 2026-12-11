# Tasks

All tasks are in `app/core`. Run `task dev:sync-api` first so `@modular-cli/sdk@dev` and `@modular-cli/tui-components@dev` from `sdk-foundation` are installed. Each task starts with the failing test it names.

## 1. module-api contract

- [x] 1.1 REQ-MOD-01..05: write `module-api` contracts (D1) with type-level tests: module context extends `AddonContext` with `moduleId`, `addons`, `settings`, `policy`; write operations return `Result`/`ResultAsync` of `CliError`; addon context type has no admin members

## 2. Policy (engine domain)

- [x] 2.1 REQ-POL-02: failing decoder tests (valid policy, community ceiling with `auth: true`, duplicate package, invalid host) and never-throws property test; implement `validate-policy.ts`
- [x] 2.2 REQ-POL-03: failing unit tests for each trust branch and property test (never `official` outside catalog, from tarball or untrusted host; manifest `trustTier` ignored); implement `compute-trust.ts`
- [x] 2.3 REQ-POL-04: failing unit tests (official above ceiling with audit item, community `auth` always false, community env needs grant, tarball `auth` denied, module ceiling) and property test (effective ⊆ declared ∩ ceiling); implement `effective-permissions.ts`

## 3. CLI home (engine domain + adapters)

- [x] 3.1 REQ-HOME-01/02: failing tests for path resolution (`MODULAR_CLI_HOME` relative and absolute, default) and layout; implement `cli-home-layout.ts`
- [x] 3.2 REQ-HOME-03: failing tests for config decoding (defaults when absent, invalid value warning + default, unknown `cli` key warning incl. `trustedRegistries`, unparseable YAML with line) and never-throws property; implement `decode-config.ts` with `yaml`
- [x] 3.3 REQ-HOME-04/05: failing tests for state and secrets decoding (valid, invalid entry ignored, newer `schemaVersion`, no `auth` grant accepted); implement `decode-state.ts`, `decode-secrets.ts`
- [x] 3.4 REQ-HOME-01/05/06: failing integration tests in a temp dir (ensure dirs, unwritable home → `CLI_HOME_UNAVAILABLE`, secrets mode warning, atomic write with two concurrent child processes, killed writer leaves original, stale tmp removed); implement `fs-cli-home.ts`

## 4. Discovery

- [x] 4.1 REQ-DISC-07: failing tests for reconciliation (hand-installed package without state, orphan state entry, disabled entry); implement `addon-home-reader.ts` (package.json + package-lock.json) and `reconcile-installed.ts`
- [x] 4.2 REQ-DISC-02/03: failing tests for `plan-cache` (same key keep, version/integrity/resolved/CLI version change rebuild, uninstalled drop) and idempotence property; implement `cache-entry.ts`, `plan-cache.ts`
- [x] 4.3 REQ-DISC-03/04/05: failing integration tests with fixture packages (stale entry re-imports only that package, corrupt cache rebuilt with one warning, invalid manifest stored as invalid and not re-imported); implement `manifest-importer.ts` and the cache step of the boot flow
- [x] 4.4 REQ-DISC-01/08 and REQ-CMD-01: failing tests for source order, dev directories (local/community, no cache, ignored when policy forbids community) and path conflicts (first wins, warning names both); implement `source.ts`, `command-tree.ts`
- [ ] 4.5 Generate `builtin-manifests.json` for modules and built-in catalog addons at `cli` build time (D2); failing test that the generated file validates with the SDK validator and matches the policy module list
- [ ] 4.6 Write `application/boot/flow.mmd` and README traceability table from D2; implement `boot.flow.ts` composing 2.x, 3.x, 4.x; failing flow test with in-memory adapters covering every warning and `INVALID_POLICY`/`CLI_HOME_UNAVAILABLE`
- [ ] 4.7 REQ-DISC-09: failing integration test with a packed fixture addon bundling its own `react` rendering a hook-based view with `tui-components`; implement `shared-instance-hooks.ts` (D6)

## 5. Execution

- [ ] 5.1 REQ-EXEC-01/02: failing tests for `ConfigPort` (env allowlist, public settings, own section only, secrets merged, schema decode failure `INVALID_ADDON_SETTINGS`); implement `config-port.ts`
- [ ] 5.2 REQ-EXEC-03/04 and REQ-POL-05: failing tests for logger (quiet without `--verbose`, records with span id), recorder (command span parent of addon spans, shared trace id, W3C id sizes, deterministic ids under test clock/ids) and one audit event per denied permission; implement `stderr-logger.ts`, `recorder.ts`, `domain/telemetry/`
- [ ] 5.3 REQ-EXEC-05: failing tests for `CAPABILITY_DENIED` and `NO_SESSION` on every method; implement `auth-unavailable.ts`
- [ ] 5.4 REQ-DISC-06 and REQ-EXEC-06: failing tests for stage 2 (path gone → `ADDON_LOAD_FAILED` and entry invalidated; throw, reject, `err("boom")` → `UNEXPECTED_FAILURE` with audit event and redaction); write `application/run-command/flow.mmd` and README from D3; implement `normalize-outcome.ts` and `run-command.flow.ts`
- [ ] 5.5 REQ-MOD-02..05: failing tests for policy view query, `addons.list()` with invalid entries, settings view with masked secrets, writes resolving `NOT_IMPLEMENTED`; implement `admin-reads/` and the module context builder
- [ ] 5.6 Expose `createEngine(deps)` from `engine/index.ts`; failing test that it wires only ports passed in (no `process` access inside `engine` outside adapters)

## 6. cli package

- [ ] 6.1 REQ-POL-01/02: write `embedded-policy.ts` (modules `addon-manager`, `config-manager`; empty catalog until `addon-lifecycle`; community ceiling `auth: false`) with a failing validation test; `PolicySourcePort` embedded adapter
- [ ] 6.2 REQ-CMD-02/03: failing tests for global flags (before/after path), `--version` from manifest, PT-BR labels and usage error exit 2, origin in command help; implement `global-flags.ts`, `ptbr-labels.ts`, `build-program.ts`
- [ ] 6.3 REQ-CMD-05/06/07/08 and REQ-EXEC-07: failing tests for execution env (TTY, `CI` values, flags), human output (message, table, data, failure with hint), JSON (one envelope, warnings only on stderr, usage error envelope), exit codes including TUI `onExit`; implement `render-human.ts`, `write-output.ts`, `create-cli.ts`
- [ ] 6.4 REQ-CMD-09: failing integration tests (first SIGINT aborts and exits 130 with no success output; second SIGINT exits immediately); implement `bin.ts` signal and last-resort handlers
- [ ] 6.5 REQ-CMD-04: failing ink-testing-library tests for the root shell and group selector (lists groups, selection runs command, `esc` back, `ctrl+c` 130) and a test that CI/no-TTY prints help; implement `tui/` and `launch-tui.ts` loaded only by dynamic import
- [ ] 6.6 REQ-CMD-10: write the module-load gate (D: lazy-loading impact) for `--help`, `--version`, headless JSON command and `--simulate-tui`, with 20 fixture addons installed; add the boundary rule forbidding static imports of `tui/` from `bootstrap/` and `adapters/`

## 7. Acceptance

- [ ] 7.1 Set up the harness (D10): fixture addons in `acceptance/fixtures/addons/` (valid headless, TUI, broken `apiVersion: 2`, throwing handler, declaring env above ceiling, bundling own `react`), publish to Verdaccio, install into a temp addon home, test entry with fixture policy; failing smoke scenario `modular-cli --version`
- [ ] 7.2 Write PT-BR features tagged per requirement (design test strategy list, plus `@REQ-ERR-08`, `@REQ-ERR-09`, `@REQ-ADDON-03`) and make them pass against the built CLI

## 8. Documentation, ADRs and roadmap

- [ ] 8.1 Check root ADRs 0002 (manifest cache), 0004 (ownership split) and 0009 (policy), already updated while writing this change, against the implementation; amend any divergence
- [ ] 8.2 Rewrite `docs/ARCHITECTURE.md` and `docs/CLI_STRUCTURE.mmd` (PT-BR) for the package names, boot and execution flows; add `GLOSSARY.md` terms (*Manifest cache*, *Policy*, *Permission ceiling*, *Policy source*, *CLI state*); update `.user/.modular-cli/config.yaml` with a commented example of the `cli` section
- [ ] 8.3 Write `README.md` (PT-BR) and `AGENTS.md` (EN) updates for `cli`, `engine`, `module-api` with run instructions using `task cli`
- [ ] 8.4 Update `ROADMAP.md`: `engine-host` status

## 9. Gates

- [ ] 9.1 In `app/core`, run `task check` (including boundaries and the module-load gate) and the acceptance suite with Verdaccio up; record the exact commands and results in this change

## Workflow follow-up

- Run `openspec validate engine-host --strict` before applying.
- Archive after implementation and verification, merging `command-dispatch`, `addon-discovery`, `addon-policy`, `cli-home`, `addon-execution` and `module-contract` into `openspec/specs/`.
