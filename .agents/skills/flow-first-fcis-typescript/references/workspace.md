# Workspace profile: several packages and independent projects

For repositories with several packages, or several pnpm projects that must be able to move to their own repositories. Single-package rules in this skill still apply inside each package.

## 1. Projects and packages

```text
repo/
├── Taskfile.yml                  # root orchestration, in dependency order
└── app/
    ├── api/                      # project: public contracts (published)
    │   ├── package.json          # gate scripts
    │   ├── pnpm-workspace.yaml   # packages: packages/*
    │   ├── pnpm-lock.yaml
    │   ├── Taskfile.yml
    │   ├── .pre-commit-config.yaml
    │   └── packages/<pkg>/src/
    ├── core/                     # project: host and implementation
    └── addons/                   # project: consumers of the public contracts
```

A **project** installs, builds and checks using only files inside it: own lockfile, lint/format/TS config and hooks. Config is duplicated between projects on purpose; no `extends` pointing outside, no `link:`, `file:` or `portal:` leaving the project, no `workspace:` on another project's package.

## 2. FCIS layers per package

Each package follows `src/{domain,application,adapters/{inbound,outbound},bootstrap}` plus optional `src/tui`; create only the folders it needs. A contract-only package (types and pure helpers that others depend on) is all `domain/`. Layer rules match paths relative to the package (`^packages/[^/]+/src/...`).

## 3. Package dependency matrix

Declare in one place which packages each package (or kind of package) may depend on, and record it in an ADR. The boundary checker enforces both **imports** and **declared dependencies** in `package.json`: an undeclared direction fails even before anything imports it. Failures name the source package, the target and the allowed list.

Typical shape: public contract packages depend on nothing internal; the implementation depends on contracts; only the composition package depends on everything; plugins depend on public contracts only, never on the implementation.

## 4. Gates per project

Each project has the same `package.json` scripts, and hooks, Task and CI call those scripts, never the tools directly:

```json
{
  "format:check": "oxfmt --check",
  "lint": "oxlint",
  "typecheck": "tsc --noEmit -p tsconfig.json",
  "boundaries": "node scripts/boundaries.ts",
  "check-project-refs": "node scripts/check-project-refs.ts",
  "test:coverage": "vitest run --coverage",
  "check": "pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run boundaries && pnpm run check-project-refs && pnpm run test:coverage"
}
```

Tool details and thresholds: [build-and-gates.md](build-and-gates.md). Vitest uses one root config with `projects: ["packages/*"]`, and coverage includes `packages/**/src/**`.

## 5. Task and prek

- Each project's `Taskfile.yml` wraps its scripts (`install`, `build`, `test`, `check`); the root `Taskfile.yml` includes them and runs `check` in dependency order.
- Each project has a `.pre-commit-config.yaml` (prek): format, lint and typecheck on `pre-commit`; coverage, boundaries and project refs on `pre-push`. The root config keeps only repository hygiene and the commit message convention.

## 6. Consuming across projects

Cross-project dependencies resolve through a package registry (a local one, such as Verdaccio, in development), exactly as an external consumer would:

- `.npmrc` in each project maps the scope to the registry.
- Publish development prereleases under a `dev` dist-tag, restoring manifests afterwards; `-dev.` versions never stay in a committed `version` field.
- Update consumers to the exact published version: `pnpm up` does not re-resolve a dist-tag already recorded in the lockfile.
- A change in a contract is published before the consuming project can typecheck against it.
