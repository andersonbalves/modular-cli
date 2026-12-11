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
| Layer and package boundaries | dependency-cruiser |
| Public contract surface | Snapshot of the public exports of `@modular-cli/sdk`; tool chosen in the `sdk-foundation` change |

Test names start with the requirement ID they provide evidence for (e.g. `REQ-ADDON-02 rejects git install specs`). Integration tests use a temporary CLI home and an in-process or containerized npm registry.

## Consequences

- Vitest transpiles independently of the TypeScript compiler API, so it works with TypeScript 7; type checking stays a separate gate.
- Tools that depend on the TypeScript compiler JS API (for example API report generators) may not support TypeScript 7 yet; the public surface snapshot tool must be validated before adoption.
- The scaffolder generates the same configuration for new addons.

## Alternatives considered

- **`node:test`.** Rejected: weaker ecosystem for property-based testing, snapshots and TUI testing.
- **ESLint instead of oxlint.** Not needed: the purity guards only need import and global restrictions, which oxlint supports, and oxlint is faster.
