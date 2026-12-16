# Tasks

## 1. Project scaffolding and naming

- [x] 1.1 REQ-DEV-03: write a failing test in each project that reads every package manifest and asserts the names and `@modular-cli` scope; then rename the placeholder folders (`api`→`sdk`, `components`→`tui-components`, `core`→`engine`, `platform`→`module-api`) and fill the manifests (version `0.1.0`); verify the test passes
- [x] 1.2 REQ-DEV-01: create each project root (`package.json` with scripts, `packageManager`, `engines.node >=26`; `pnpm-workspace.yaml`; `.npmrc` mapping `@modular-cli` to `http://localhost:48873/` with the commented placeholder token; `tsconfig.base.json` strict for TS 7) and an empty `src/index.ts` per package; verify `pnpm install` and `pnpm run build` succeed in each project
- [x] 1.3 Create the empty, runnable `app/core/acceptance/` project (own `package.json`, cucumber configuration, PT-BR language); verify its run command exits 0 with no features
- [x] 1.4 Write `README.md` (PT-BR) and `AGENTS.md` (EN) for each project and package, stating role, allowed dependencies (from the package boundary ADRs) and commands; verify every documented command runs as written

## 2. Local registry

- [x] 2.1 REQ-DEV-04: add Verdaccio to `server/compose.yaml` with `server/verdaccio/config.yaml` (scope without proxy, `**` proxied, anonymous publish) and a named volume; write an integration script that asserts an unpublished `@modular-cli/x` returns 404 without an uplink request and a third-party package resolves; verify the script passes against the running container

## 3. Formatting, linting and purity guards

- [x] 3.1 REQ-GATE-01: add oxfmt and oxlint to each project with `format`, `format:check` and `lint` scripts; add `test/gates/` fixtures (unformatted file, lint error) and Vitest tests asserting each command fails and names the file; verify the tests pass and fixtures are excluded from normal runs
- [x] 3.2 REQ-GATE-07: write failing gate fixtures (`Date.now()`, `process`, `node:fs` import in `domain/`; `ink` import in `*.state.ts`; argument-less `new Date()`), then configure oxlint overrides (D5); verify each fixture test fails with the file and forbidden item; record any rule oxlint cannot express for task 5.2
- [x] 3.3 REQ-GATE-01: add `typecheck` (`tsc --noEmit`, TS 7) to each project with a type-error fixture and test; verify the test passes

## 4. Tests and coverage

- [x] 4.1 REQ-GATE-04: configure Vitest (projects = packages) with fast-check and v8 coverage thresholds (global lines 90; `domain/**` and `*.state.ts` lines 95; only `src/**`); add a fixture package below each threshold and tests asserting `test:coverage` fails showing measured value and threshold; verify an empty project passes

## 5. Boundaries

- [x] 5.1 Spike D6: write the layer and package boundary fixtures (domain → outbound, application → inbound, tui → bootstrap, module → engine, addon → module-api, sdk → any `@modular-cli` package) with tests expecting failure, then try dependency-cruiser with the swc parser and no TS pre-compilation; if it cannot pass every fixture with TS 7, implement the `oxc-parser` script; record the outcome in root ADR 0007
- [x] 5.2 REQ-GATE-05/06: implement the chosen checker as the `boundaries` script with the full layer matrix and package matrix (imports and declared manifest dependencies), plus any purity rule left from 3.2; verify all boundary fixture tests fail as expected and allowed directions are not reported
- [x] 5.3 REQ-DEV-02: write fixtures (`link:`/`file:` to another project, `workspace:` to an unknown package, `-dev.` version in a source manifest) and tests, then implement `scripts/check-project-refs` per D9; verify fixtures fail with file and dependency named and an internal `workspace:` passes

## 6. Project check command and Taskfiles

- [x] 6.1 REQ-GATE-09: add the `check` script per project (format:check, lint, typecheck, boundaries, check-project-refs, test:coverage) and a per-project `Taskfile.yml` wrapping scripts (`install`, `build`, `check`, `test`); verify `task check` in each project passes on the clean tree and fails on each fixture when pointed at it
- [x] 6.2 REQ-DEV-09: add the root `Taskfile.yml` with `includes` (api, core, examples with `dir`) and `check` running api → core → examples; verify a failing fixture in core makes `task check` exit non-zero naming core
- [x] 6.3 REQ-DEV-08: add root task `cli` setting `MODULAR_CLI_HOME={{.ROOT_DIR}}/.user/.modular-cli`, and `.gitignore` rules keeping only `.user/.modular-cli/config.yaml` tracked; verify with `task --dry cli` and `git check-ignore` on a generated file
- [x] 6.4 Add root tasks `registry:up`, `registry:down`, `registry:reset`; verify each against Docker and that `reset` empties the storage volume

## 7. Development publishing and sync

- [x] 7.1 REQ-DEV-05: write the publish test first (two runs give distinct `-dev.` versions, `dev` tag on the latest, source manifests unchanged; failing-check fixture publishes nothing; registry down fails naming `task registry:up`), then implement `publish:dev` in the api project per D7 with manifest restore in `finally`; verify the test passes against Verdaccio
- [x] 7.2 REQ-DEV-06: implement root task `dev:sync-api` (publish, then `pnpm up @modular-cli/sdk@dev @modular-cli/tui-components@dev` in core and addons-examples); verify consumer lockfiles record the new versions and a failed publish leaves consumers unmodified
- [x] 7.3 REQ-DEV-01: verify isolation by copying each project to a temp directory and running install, build and check against the registry (scripted)

## 8. Git hooks

- [x] 8.1 REQ-GATE-02: add per-project `.pre-commit-config.yaml` (pre-commit: oxfmt, oxlint, typecheck; pre-push: test:coverage, boundaries, check-project-refs) calling `pnpm run` scripts; verify with `prek run --files app/api/<file>` that core and examples hooks are skipped
- [x] 8.2 REQ-GATE-08: add the root `.pre-commit-config.yaml` hygiene builtins (D3); verify private-key, merge-conflict, invalid YAML and >500 KiB fixtures are rejected
- [x] 8.3 REQ-GATE-03: add root commit-msg hook with commitlint and a self-contained `commitlint.config.mjs` (conventional types, required scope in `api, core, examples, server, openspec, docs, skills`); verify `feat(api): x` passes and `feat: x`, `feat(web): x` and `updates` fail listing the allowed scopes or format
- [x] 8.4 REQ-DEV-07: add root task `setup` (tool version checks from `packageManager`/`engines` and Task/prek/Docker minimums, `registry:up`, install every project, `prek install` for pre-commit, commit-msg and pre-push); verify on a fresh clone, and verify a PATH without `task` fails naming it before changing anything

## 9. Integration and documentation

- [x] 9.1 Update root ADR 0007 (oxfmt, boundary checker chosen, any oxlint gaps) and `ROADMAP.md` (change status); verify links in `docs/adr/README.md` resolve
- [x] 9.2 End-to-end: on a fresh clone run `task setup`, `task check`, `task dev:sync-api`, one commit and one push exercising all hooks; record the commands and actual results in this change

## Workflow follow-up

- Run `openspec validate workspace-foundation --strict` before applying.
- Archive the change after implementation and verification, merging `development-workflow` and `quality-gates` into `openspec/specs/`.
