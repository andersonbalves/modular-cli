# Proposal

## Why

The repository holds three projects (`app/api`, `app/core`, `app/addons-examples`) that will become separate Git repositories, but today they are empty placeholders with outdated package names and no tooling. Every later change (`sdk-foundation`, `engine-host`, `addon-lifecycle`, `runtime-distribution`, `observability`) needs working projects, a way to consume one project's packages from another exactly as separate repositories would, and quality gates that enforce Flow-First FCIS from the first line of code.

## What Changes

- Turn each of `app/api`, `app/core` and `app/addons-examples` into an independent pnpm project with its own lockfile, `.npmrc`, TypeScript 7 strict configuration, scripts and documentation, sharing nothing through the filesystem.
- Rename package folders to the names in the package boundary ADRs: `app/api/packages/{sdk,tui-components}`, `app/core/packages/{cli,engine,module-api,modules/*}`, all under the `@modular-cli` scope.
- Add a local private npm registry (Verdaccio) to `server/compose.yaml`. It hosts `@modular-cli/*` locally and proxies everything else to the public npm registry.
- Cross-project dependencies resolve only through the local registry: the api project publishes unique development prereleases under the `dev` dist-tag, and the consuming projects update to them. No `link:`, `file:` or `workspace:` references cross project boundaries.
- Add Task (`Taskfile.yml`) automation: one Taskfile per project, plus a root Taskfile that includes them and orchestrates cross-project flows (setup, registry up/down, publish-and-sync, run-all checks).
- Add prek Git hooks: one configuration per project (format, lint, typecheck on pre-commit; tests with coverage thresholds and layer-boundary check on pre-push), plus a root configuration with repository hygiene checks and conventional commit validation with restricted scopes.
- Adopt the oxc toolchain for formatting and linting (oxfmt, oxlint), Vitest + fast-check with coverage thresholds (95% for `domain/` and `*.state.ts`, 90% global), and a skeleton Cucumber acceptance project in `app/core/acceptance/`.
- Run a spike to choose the layer-boundary checker that works with TypeScript 7 (dependency-cruiser with a non-TypeScript parser, or an alternative), and record the outcome.
- Development tasks that run the CLI set `MODULAR_CLI_HOME` to `./.user/.modular-cli`. Reading that variable is implemented in `engine-host`, not here.
- Update root ADR 0007 (quality toolchain) to name oxfmt and the outcome of the layer-boundary spike.

## Capabilities

### New Capabilities

- `development-workflow`: how developers set up, build and run the projects, operate the local registry, and propagate packages from one project to another through it.
- `quality-gates`: the checks that guard every commit and push (formatting, linting, type checking, tests with coverage thresholds, layer and package boundaries, commit message convention) and how they map to each project.

### Modified Capabilities

None.

## Impact

- **Projects:** `app/api`, `app/core`, `app/addons-examples` (structure, manifests, configuration); `server/compose.yaml`; repository root (`Taskfile.yml`, `.pre-commit-config.yaml`, commitlint configuration, `.gitignore`).
- **Package renames:** `api` → `sdk`, `components` → `tui-components`, `core` → `engine`, `platform` → `module-api` (folders are empty placeholders today, so nothing breaks).
- **Developer tools required on the host:** Docker, Node.js 26, pnpm, Task, prek.
- **Public contracts:** none yet. Package names and the `@modular-cli` scope are fixed here and become part of the contracts specified by `sdk-foundation`.
- **ADRs and docs:** root ADR 0007 updated; `app/api/docs/adr/0001` and `app/core/docs/adr/0001` are the source for folder names and the dependency matrix enforced by the gates; `ROADMAP.md` status updated.
- **Risk level:** trivial (tooling and project structure, no runtime behavior). Main risk: tools that depend on the TypeScript compiler JS API do not work with TypeScript 7, which the boundary-checker spike addresses.
- **Non-goals:** any runtime behavior of the CLI (`sdk`, `engine`, `cli` code comes in later changes); a CI pipeline; local `link:` overrides between projects (option kept for later if the registry-only flow proves too slow); splitting the projects into separate Git repositories.
- **References:** GLOSSARY.md (SDK, Engine, Module API, Module, CLI home); root ADR 0007; `app/api/docs/adr/0001-package-boundaries.md`; `app/core/docs/adr/0001-package-boundaries.md`.
