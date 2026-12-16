# Tasks

Projects: `app/core` (engine, modules, cli, acceptance) and `app/addons-examples`. Run `task dev:sync-api` first. Each task starts with the failing test it names.

## 1. Development wiring

- [x] 1.1 Add `.user/.npmrc` (`@modular-cli:registry=http://localhost:48873/`), set `NPM_CONFIG_USERCONFIG` in root task `cli`, and add `packages/cli/dev/bin-dev.mjs` with the development policy (D12) excluded from `files`; failing test that the published `cli` tarball contains no `dev/` and that `bin.ts` wires the embedded policy

## 2. Engine domain

- [x] 2.1 REQ-INST-01: failing tests for spec parsing (name, scoped name, range, dist-tag, `.tgz` path, directory rejected); implement `install-spec.ts`
- [x] 2.2 REQ-INST-03: extend the existing version picker and Verdaccio contract tests for bare names, ranges, tags, one/multiple results, missing peers, prerelease addon and SDK versions; normalize npm output, retain the original selector in state, and implement backward-compatible state decoding
- [x] 2.3 REQ-INST-07/09: failing decision-table and property tests for `decide-consent.ts` (D8); implement
- [x] 2.4 REQ-INST-04/11: revise `plan-generation.ts` and `journal.ts` to distinguish pre-commit cleanup, leased generations and post-commit collection; test pointer-at-target recovery, rollback targets, and repeated application of recovery effects
- [x] 2.5 Revisit completed tasks 2.1 and 2.3: test tarball paths versus package names and invalid selectors, plus the consent decision table for existing grants, interactive rejection, ceilings and new permissions; correct any divergence from the revised specs

## 3. Engine adapters

- [x] 3.1 REQ-INST-12: choose and verify a Windows/Unix OS advisory-lock implementation and supported filesystems; implement stable lock files and process-held locks, nonblocking contention diagnostics, crash release, fail-closed unsupported filesystems and total resource ordering; test multiple independent processes and simultaneous stale metadata recovery (D7)
- [x] 3.2 REQ-INST-13/14: failing tests with a fake npm binary (flags present, no `--userconfig`, `--registry` only when given, error mapping per pattern, abort kills the process group); implement `npm-client.ts` (D6)
- [x] 3.3 REQ-INST-05: failing integration test with a fixture whose manifest writes a file at import (file appears only from the child; invalid manifest → code; hang → `INSPECTION_TIMEOUT`); implement `manifest-inspector.ts` (D4)
- [x] 3.4 REQ-INST-04/08/11: integration tests and implementation for staging, atomic pointer replacement, rollback, shared/exclusive generation leases and safe cleanup of active-reader generations; atomic state and secret writes (0600), including cross-process reader/cleanup races
- [x] 3.5 REQ-CFG-02/04: failing tests for `yaml-editor.ts` (comments and order preserved, only target path changes as property, anchors/multi-doc refused with `CONFIG_FILE_INVALID`); implement (D10)

## 4. Engine flows and module-api writes

- [x] 4.1 Write `application/addons/prepare.flow` and `commit.flow` diagrams and README; implement and test idempotent journal replay for install, update, uninstall and rollback, state/cache/secret deletion, read-only fail-closed boot and crashes at each write boundary
- [x] 4.2 REQ-INST-02: test and implement policy gates before npm for known blocked packages and again after staging with the lockfile origin, before consent or commit
- [x] 4.3 REQ-INST-06: failing integration tests (community `postinstall` never runs; official allowlisted rebuild runs only listed packages; rebuild failure → `INSTALL_SCRIPTS_FAILED` with commit kept); implement post-commit rebuild (D5)
- [x] 4.4 REQ-INST-09/10/11: failing tests for update (all and one, kept grants, nothing to update), uninstall (state, cache, secrets removed; config section kept; unknown → `ADDON_NOT_INSTALLED`) and rollback (`NO_ROLLBACK_AVAILABLE`); implement
- [x] 4.5 REQ-ADM-02/03: failing tests for enable/disable (module refused, idempotent no rewrite) and grant/revoke rules; implement `admin-writes.ts`
- [x] 4.6 REQ-CFG-01..05: failing tests for config flows (show sources, get unknown, set valid/invalid/policy key, addon set secret vs plain, reset with backup and confirmation); implement `application/config/`
- [x] 4.7 REQ-MOD-05: implement module-api writes and two-phase prepared handles with command ownership, single-use commit, idempotent abort and automatic cleanup; cover cancellation boundaries, post-commit failures and scaffold target refusal

## 5. Modules

- [x] 5.1 Create `addon-manager` (D11) with manifest commands under root `addon` and `init addon`; failing handler tests using `@modular-cli/sdk/testing` plus a fake module context for install, update, uninstall, rollback, list, enable, disable, permissions; implement handlers and flows
- [x] 5.2 REQ-INST-07: failing ink-testing-library tests for `ConsentView` (shows tier, origin, declared vs effective, env checkboxes, confirm/cancel) and `InstallProgressView` (cancel before commit); implement with `*.state.ts` reducers
- [x] 5.3 REQ-ADM-01: failing tests for list output (human table and `--json` array, invalid entries); implement
- [x] 5.4 REQ-SCAF-01..03: failing tests for the scaffold file plan (names, peer ranges from host SDK, reserved prefix, non-empty target) and wizard reducer; write templates and implement `init addon`
- [x] 5.5 Create `config-manager` with `config show|get|set|addon|reset`; failing handler and `ConfigView` tests; implement
- [x] 5.6 Add both modules to the embedded and development policies' module lists and to the build-time `builtin-manifests.json`; failing test that boot exposes their commands without importing them

## 6. Example addons

- [x] 6.1 Rewrite `app/addons-examples/packages/skills` as `@modular-cli/addon-skills` (FCIS layout, `install skill` / `list skill`, TUI views, tests with `sdk/testing`); verify typecheck, lint, tests and `publish:dev` to Verdaccio
- [x] 6.2 Write `app/addons-examples/packages/devin` as `@modular-cli/addon-devin` (`devin sessions list` via `auth.fetch`, `baseUrl` config field, `auth: true`); tests cover the `NO_SESSION` and stubbed-success paths; verify and publish
- [x] 6.3 Add an `addons-examples` publish task wired into root `dev:sync-api`-style flow (`task examples:publish-dev`); verify both packages appear under the `dev` tag

## 7. Acceptance

- [x] 7.1 Add fixtures (community with `postinstall`, official with allowlisted native-script fixture, manifest with side effects, versions with different SDK peer ranges, new permission on update) published to Verdaccio; failing smoke `addon install @modular-cli/addon-skills`
- [x] 7.2 Write the PT-BR features from the design test strategy tagged per requirement and make them pass, including crash-point scenarios driven by a test hook that kills the CLI at named steps
- [x] 7.3 Generated-project test: `init addon`, install deps from Verdaccio, typecheck/lint/test, run via `MODULAR_CLI_DEV_ADDONS`

## 8. Documentation, ADRs and roadmap

- [x] 8.1 Check core ADR 0002 (staged install) and root ADRs 0004/0009, written with this change, against the implementation; amend any divergence
- [x] 8.1a Reconcile existing engine and CLI AGENTS guides, core ADR 0002 and root ADR 0004 with generation leases, lock semantics, user-owned config writes and secret deletion recovery
- [x] 8.2 Rewrite `docs/ADDON_DISTRIBUTION.md` (PT-BR): publishing an addon, peer dependency on the SDK, no install scripts, catalog and trust, consent, rollback; add `GLOSSARY.md` terms (*Generation*, *Install scripts allowlist*, *Consent*)
- [x] 8.3 README (PT-BR) and AGENTS (EN) for both modules and both example addons
- [x] 8.4 Update `ROADMAP.md`: `addon-lifecycle` status

## 9. Gates

- [x] 9.1 Run `task check` in `app/core` and `app/addons-examples`, the acceptance suite with Verdaccio up and the generated-project test; record the exact commands and results in this change

### Gate results (2026-12-11)

- `task core:check`: exit 0 (`oxfmt --check` 255 files, `oxlint` 0 warnings / 0 errors on 227 files, `tsc --noEmit`, `boundaries` 212 modules, `check-project-refs` 7 manifests, Vitest 73 test files / 615 passed with coverage thresholds met)
- `task examples:check`: exit 0 (`oxfmt --check` 37 files, `oxlint` 0 warnings / 0 errors, `tsc --noEmit`, `boundaries` 15 modules, `check-project-refs` 3 manifests, Vitest 10 test files / 82 tests, 100% line coverage)
- `task examples:publish-dev`: exit 0 (`@modular-cli/addon-devin` and `@modular-cli/addon-skills` published to `http://localhost:48873/` under `dev`)
- `pnpm --dir app/core --filter modular-cli-acceptance run test`: exit 0 (73 scenarios, 507 steps passed against Verdaccio)
- `pnpm --dir app/core --filter modular-cli-acceptance run test:generated`: exit 0 (`init addon`, install from Verdaccio, `build`, `typecheck`, `lint`, `test`, and execution via `MODULAR_CLI_DEV_ADDONS`)
- `openspec validate addon-lifecycle --strict`: exit 0 (`Change 'addon-lifecycle' is valid`)

## Workflow follow-up

- Run `openspec validate addon-lifecycle --strict` before applying.
- Archive only after `engine-host` is archived (the `module-contract` MODIFIED delta needs its base spec), merging `addon-installation`, `addon-administration`, `configuration-management`, `addon-scaffolding` and the `module-contract` change into `openspec/specs/`.
