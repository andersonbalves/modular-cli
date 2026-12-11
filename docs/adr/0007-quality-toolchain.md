# 0007. Quality toolchain

- Status: accepted
- Date: 2026-12-11

## Context

Each pnpm project (api, core, addon projects) must enforce Flow-First FCIS (pure core, effects in the shell, layer boundaries) and trace every requirement to tests. Addon authors use the same toolchain through the scaffolder and the authoring skill, so it must be modern, fast and consistent across projects.

## Decision

| Gate | Tool |
| :--- | :--- |
| Unit and property tests | Vitest + fast-check |
| TUI components and screens | ink-testing-library (under Vitest) |
| Acceptance (BDD) | @cucumber/cucumber in a standalone `app/core/acceptance/` project that runs the built binary; features in PT-BR, tagged `@REQ-<AREA>-NN` |
| Type checking | `tsc --noEmit` with TypeScript 7, strict |
| Lint and purity guards | oxlint, with `no-restricted-imports` / `no-restricted-globals` on `domain/` and `*.state.ts` |
| Formatting | oxfmt (code and config files; Markdown is left to authors) |
| Layer and package boundaries | dependency-cruiser with the swc parser and no TypeScript pre-compilation, driven by `scripts/boundaries.ts` (spike outcome below) |
| Public contract surface | Snapshot of the public exports of `@modular-cli/sdk`; tool chosen in the `sdk-foundation` change |

Test names start with the requirement ID they provide evidence for (e.g. `REQ-ADDON-02 rejects git install specs`). Integration tests use a temporary CLI home and an in-process or containerized npm registry.

## Consequences

- Vitest transpiles independently of the TypeScript compiler API, so it works with TypeScript 7; type checking stays a separate gate.
- Tools that depend on the TypeScript compiler JS API (for example API report generators) may not support TypeScript 7 yet; the public surface snapshot tool must be validated before adoption.
- The scaffolder generates the same configuration for new addons.

## Layer boundary checker spike (`workspace-foundation`)

TypeScript 7 has no JavaScript compiler API, so the checker must not ask the `typescript` package to parse code. dependency-cruiser 18 with `parser: "swc"` and no TypeScript pre-compilation passed every boundary fixture with TypeScript 7 installed: forbidden layer and package directions (imports and declared dependencies), plus `import type`, re-exports, `export *`, dynamic `import()`, side-effect imports and `.tsx` files. The planned fallback (an own script on `oxc-parser`) was therefore not needed for boundaries. `@swc/core` ships its native binary as an optional platform package, so its postinstall is denied in `allowBuilds`.

## oxlint gaps

oxlint 1.97 has no `no-restricted-syntax`, so argument-less `new Date()` (a clock read) cannot be expressed as a lint rule. `scripts/boundaries.ts` covers it by parsing `domain/` and `*.state.ts` files with `oxc-parser` and reporting the node with file, line and column. Every other purity guard (`node:*` I/O modules, `process`, `console`, `Date.now`, `Math.random`, `crypto.randomUUID`, `react`, `ink`) is an oxlint override.

## Local development registry

Cross-project packages resolve through a local Verdaccio registry (`server/compose.yaml`). `pnpm up` does not re-resolve a dist-tag already recorded in a lockfile, so `task dev:sync-api` passes the exact published `-dev.` version to consumers that declare the dependency.

## Alternatives considered

- **`node:test`.** Rejected: weaker ecosystem for property-based testing, snapshots and TUI testing.
- **ESLint instead of oxlint.** Not needed: the purity guards only need import and global restrictions, which oxlint supports, and oxlint is faster.
