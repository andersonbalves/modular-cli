# Design

## Context

See proposal.md (Why). The three projects exist only as empty placeholders. The host has Node.js 26, pnpm 12, Task 3.55, prek 0.6 and Docker. TypeScript 7 is the native (Go) compiler and has no JavaScript compiler API, so tools built on that API (Prettier's TypeScript parsing, typescript-eslint, possibly dependency-cruiser) cannot be assumed to work.

Package names and the dependency matrix come from `app/api/docs/adr/0001-package-boundaries.md` and `app/core/docs/adr/0001-package-boundaries.md`. Tooling choices come from root ADR 0007.

## Goals / Non-Goals

**Goals:**
- Each project is self-contained: everything it needs to install, build, check, hook and publish lives inside its directory, so moving it to its own repository is a copy.
- One source of truth per command: package scripts define *what* runs; Task orchestrates; prek decides *when*.
- Gates are proven to fail: each gate has a fixture that violates it and a test asserting the failure.

**Non-Goals:**
- Product code in any package (only empty entry points so builds and gates have something to run on).
- Real releases, changelogs or version policy for stable versions.
- Publishing core or example packages to the registry (needed later by `addon-lifecycle` and `runtime-distribution`).

## Decisions

### D1. Project layout

```text
<repo>/
  Taskfile.yml                 includes app/api, app/core, app/addons-examples (+ dir); cross-project tasks
  .pre-commit-config.yaml      root: hygiene builtins + commit-msg (conventional commits)
  commitlint.config.mjs        self-contained rules (no `extends`), allowed scopes
  server/compose.yaml          verdaccio (+ server/verdaccio/config.yaml, named volume for storage)
  .user/.modular-cli/          development CLI home (only config.yaml tracked)
  app/api/
    package.json               private root: scripts, devDependencies, packageManager, engines
    pnpm-workspace.yaml        packages/*
    .npmrc                     @modular-cli:registry=http://localhost:48873/
    Taskfile.yml               install, build, check, test, publish:dev
    .pre-commit-config.yaml    project hooks
    tsconfig.base.json         strict TS 7 options shared by packages
    vitest.config.ts           projects = packages/*, coverage thresholds
    .oxlintrc.json             lint + purity guards
    boundaries.config.*        layer + package rules (tool decided in D6)
    scripts/                   publish-dev, check-project-refs
    test/gates/                violating fixtures + tests asserting each gate fails
    packages/sdk, packages/tui-components
  app/core/      (same shape) packages/{cli,engine,module-api,modules/{addon-manager,config-manager}}, acceptance/
  app/addons-examples/ (same shape) packages/{skills,devin}
```

Each package has `package.json`, `tsconfig.json`, `src/` with an empty entry point, `README.md` (PT-BR) and `AGENTS.md` (EN). Contract-only packages (`sdk`, `module-api`) have no layer folders; the others get the FCIS layer folders only when code arrives.

*Alternative:* one root pnpm workspace with all projects. Rejected: it would hide cross-project filesystem coupling, which is exactly what we want to make impossible.

### D2. Command ownership

```text
package.json scripts  = WHAT    format, format:check, lint, typecheck, boundaries, test, test:coverage, build, check
Taskfile.yml          = ORCHESTRATION  per project (wraps scripts) and root (setup, registry:*, check, dev:sync-api, cli)
prek                  = WHEN    pre-commit / commit-msg / pre-push call the same scripts
```

Hooks call `pnpm run <script>` with `language: system`, so a manual `pnpm run check` and a hook produce the same findings (REQ-GATE-09). Task never re-implements a script.

### D3. Hook stages (prek workspace mode)

| Stage | Root config | Project config (runs only if the project has files involved) |
|---|---|---|
| pre-commit | `check-added-large-files --maxkb=500`, `detect-private-key`, `check-merge-conflict`, `check-yaml`, `check-json`, `check-case-conflict`, `check-illegal-windows-names`, `end-of-file-fixer`, `trailing-whitespace` | `oxfmt` on staged files (rewrites, fails), `oxlint` on staged files, `typecheck` (whole project, no filenames) |
| commit-msg | `commitlint --edit` (node hook with commitlint as additional dependency) | — |
| pre-push | — | `test:coverage`, `boundaries`, `check-project-refs` |

prek's workspace mode discovers the project configs and scopes file selection per project (REQ-GATE-02). The commit-msg hook lives only in the root config so the message is validated once; each project receives a copy when it moves to its own repository.

*Alternative:* tests on pre-commit. Rejected: slow commits push developers to `--no-verify`.

### D4. Coverage thresholds

Vitest with the v8 provider, configured per project: global `lines: 90`, and glob thresholds `**/src/**/domain/**` and `**/*.state.ts` at `lines: 95`. Coverage counts only `src/**` (excluding tests, fixtures and `bootstrap/bin.ts`). With no source files, `coverage.all` reports nothing and the gate passes (REQ-GATE-04 last scenario).

### D5. Purity guards with oxlint

`.oxlintrc.json` overrides for `**/src/**/domain/**` and `**/*.state.ts`:
- `no-restricted-imports`: `node:*` I/O modules (`fs`, `child_process`, `net`, `http`, `https`, `os`, `process`...), `react`, `ink`;
- `no-restricted-globals` / `no-restricted-properties`: `process`, `console`, `Date.now`, `Math.random`, `crypto.randomUUID`;
- argument-less `new Date()` through a `no-restricted-syntax` selector, if supported by the oxlint version; otherwise a small custom check in the boundaries script.

### D6. Layer and package boundary checker (spike first)

The checker must parse TypeScript without the TypeScript compiler API. Spike order, stopping at the first that passes the gate fixtures:

1. **dependency-cruiser** with TypeScript pre-compilation dependencies disabled and its non-TypeScript parser (swc), rules expressing the layer matrix (REQ-GATE-05) and the package matrix (REQ-GATE-06).
2. **Own script on `oxc-parser`**: extract import specifiers per file, classify by path (layer) and package name, evaluate a declarative rule table. Small, fast, and in the same toolchain family as oxlint/oxfmt.

The package matrix is also checked at manifest level (declared dependencies in `package.json`), which catches a forbidden dependency before any import exists. The result of the spike is recorded in root ADR 0007.

### D7. Local registry and development publishing

Verdaccio in `server/compose.yaml` (port 4873, named volume). `server/verdaccio/config.yaml`:
- `@modular-cli/*`: `access: $all`, `publish: $anonymous`, **no `proxy`** (REQ-DEV-04: never fetched from the public registry);
- `**`: `access: $all`, `proxy: npmjs`.

Projects map only the scope to Verdaccio in `.npmrc`; third-party packages come from the public registry directly. The full proxy is used later by the CLI's addon home. Because npm-compatible clients refuse to publish without credentials, each project's `.npmrc` sets a placeholder token for `//localhost:48873/` (local only, not a secret).

`publish:dev` (api project, `scripts/publish-dev.*`):

```mermaid
flowchart TD
    S["task dev:sync-api"] --> R{"D: registry reachable?"}
    R -->|No| F1["F: exit 1, 'run task registry:up'"]
    R -->|Yes| C["E: api check (format, lint, typecheck, boundaries, tests)"]
    C -->|Fails| F2["F: exit 1, nothing published"]
    C -->|Passes| V["P: compute version base-dev.UTCtimestamp for every public package"]
    V --> W["E: back up manifests, write versions in place"]
    W --> P["E: pnpm -r publish --tag dev (workspace: ranges rewritten to the new versions)"]
    P -->|Fails| F3["F: restore manifests, exit 1, consumers untouched"]
    P -->|Published| X["E: restore manifests (always, in finally)"]
    X --> U["E: core and addons-examples: pnpm up @modular-cli/sdk@dev @modular-cli/tui-components@dev"]
    U --> O["P: print published versions and updated lockfiles"]
```

Versions are written in place for the duration of the publish so `workspace:` ranges between `sdk` and `tui-components` resolve to the matching prerelease, then restored unconditionally; source manifests never carry dev versions.

*Alternative:* Changesets snapshot releases. Deferred to real releases: snapshot mode requires pending changeset files and leaves version and changelog edits to discard.

### D8. Root Taskfile

| Task | Does |
|---|---|
| `setup` | checks tool versions (REQ-DEV-07), `registry:up`, installs every project, `prek install` (pre-commit, commit-msg, pre-push) |
| `registry:up` / `registry:down` / `registry:reset` | Docker Compose lifecycle; `reset` drops the storage volume |
| `check` | `api:check` → `core:check` → `examples:check`, stops at first failure and names the project (REQ-DEV-09) |
| `dev:sync-api` | D7 flow (REQ-DEV-05/06) |
| `cli` | runs the core CLI with `MODULAR_CLI_HOME={{.ROOT_DIR}}/.user/.modular-cli` (REQ-DEV-08); functional once `engine-host` lands |

### D9. Cross-project reference check

`scripts/check-project-refs` in each project scans `package.json` files and `pnpm-lock.yaml` for `link:`, `file:`, `portal:` and relative paths that resolve outside the project directory, and for `workspace:` pointing to packages not in the project (REQ-DEV-02). Runs on pre-push and in `check`.

### D10. Initial versions and engines

Every package starts at `0.1.0`. Each project root pins `packageManager` (pnpm) and `engines.node` (`>=26`); `setup` reads the same values to check tool versions.

## Flow-First FCIS notes

This change ships tooling, not product flows; there is no domain pipeline. The only flow is D7, documented above in P/D/E/F form.

### Failure contract (developer-facing)

| Condition | Result |
|---|---|
| Registry unreachable | Exit 1, message names `task registry:up` |
| Project check fails before publish | Exit 1, nothing published, consumers unchanged |
| Publish fails midway | Exit 1, manifests restored, consumers unchanged; already-published prereleases stay (harmless, unique versions) |
| Missing or old tool in `setup` | Exit 1 before any change, names tool and version |
| Gate violation | Hook aborts commit/push, output names file and rule |

### Test strategy

| Requirement | Evidence |
|---|---|
| REQ-DEV-01 | Script test: copy a project to a temp directory, run install/build/check against the registry |
| REQ-DEV-02 | Gate fixture with a `link:../../api/...` dependency; test asserts `check-project-refs` fails naming it; positive case with internal `workspace:` |
| REQ-DEV-03 | Test reading all manifests and asserting names |
| REQ-DEV-04 | Integration script against running Verdaccio: unknown `@modular-cli/x` → 404 with no uplink request in logs; third-party package resolves |
| REQ-DEV-05 / 06 | Run `dev:sync-api` twice: distinct versions, `dev` tag on latest, consumer lockfiles updated, source manifests unchanged; failing-check fixture publishes nothing |
| REQ-DEV-07 | Run `setup` with a PATH lacking `task`: fails naming it, no files changed |
| REQ-DEV-08 | Task dry-run (`task --dry cli`) shows `MODULAR_CLI_HOME`; `git check-ignore` on generated files |
| REQ-DEV-09 | Introduce a failing fixture in core; `task check` exits non-zero naming core |
| REQ-GATE-01..08 | `test/gates/` per project: one violating fixture per rule (lint, type error, unformatted file, domain import of outbound, module → engine, `Date.now()` in domain, `ink` in `*.state.ts`, private key, bad YAML, bad commit message); Vitest tests run the gate command on the fixture and assert failure and message. Fixtures are excluded from normal runs |
| REQ-GATE-02 | `prek run --files app/api/<file>` output shows core/examples hooks skipped |
| REQ-GATE-04 | Fixture project with measured coverage below each threshold |
| REQ-GATE-09 | Same fixtures run via hook and via `pnpm run check` produce the same findings |

Gherkin acceptance does not apply: no end-user behavior. The `app/core/acceptance/` project is created as an empty, runnable skeleton (own `package.json`, cucumber configuration, PT-BR language setting) for `engine-host`.

### Exceptions to architecture rules

- Tooling scripts under `scripts/` and `test/gates/` are imperative shell code with no domain layer; they are not product code and are excluded from coverage thresholds.

## Risks / Trade-offs

- [No boundary checker works with TS 7] → D6 fallback is our own `oxc-parser` script; both options are verified against the same gate fixtures.
- [oxfmt or oxlint rule gaps (e.g. `no-restricted-syntax`)] → cover gaps in the boundaries script; record in ADR 0007.
- [commitlint in prek's isolated node environment cannot resolve shareable configs] → `commitlint.config.mjs` defines rules inline with no `extends`.
- [Registry-only flow is slow for daily work on api + core] → measured during apply; fallback is the deferred local-link option (proposal non-goal), changing only `dev:sync-api`.
- [Verdaccio storage grows with dev prereleases] → `registry:reset`; storage is disposable.
- [Placeholder token in `.npmrc` mistaken for a secret] → comment in the file; token only valid for `localhost`.
- [Interrupted publish leaves dev versions in manifests] → restore in `finally`; `check-project-refs` also fails on manifest versions containing `-dev.`.

## Migration Plan

1. Rename the placeholder folders (`api`→`sdk`, `components`→`tui-components`, `core`→`engine`, `platform`→`module-api`); they contain only empty files.
2. Add project scaffolding, then root Taskfile, compose and hooks.
3. Run the boundary spike before writing boundary fixtures.
4. Rollback: revert the commit; nothing outside the repository depends on it, and `registry:reset` clears local state.
