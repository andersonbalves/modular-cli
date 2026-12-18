# core (agent guide)

The CLI itself: `cli` (entry shell, bin `modular-cli`), `engine` (implementation), `module-api` (privileged contract) and `modules/*` (built-in addons). Includes `acceptance/`, the Cucumber project (PT-BR Gherkin) that runs the built binary.

Consumes `@modular-cli/sdk` and `@modular-cli/tui-components` only through the local registry (see `task dev:sync-api`). No `link:`, `file:` or cross-project `workspace:` references.

## Commands (run inside this directory)

```sh
pnpm install            # dependencies (local registry must be running: `task registry:up` at the repository root)
pnpm run build
pnpm run check          # every gate; the same checks the Git hooks run
pnpm run test
pnpm run boundaries     # layer and package boundaries (scripts/boundaries.ts, boundaries.config.ts)
pnpm run evidence       # test evidence per source file (--list shows all; evidence.config.ts)
pnpm run mutation --target <file> --test <file>   # domain mutation pilot, on demand (docs/mutation-pilot.md)
```

## Rules

- This directory is an independent project: install, build and check using only files inside it.
- Layout per package: `src/{domain,application,adapters/{inbound,outbound},bootstrap}` plus optional `src/tui`. `domain/` and `*.state.ts` are pure: no I/O, clock, randomness, `process`, `console`, `react` or `ink` (oxlint guards and `new Date()` check in `scripts/boundaries.ts`).
- Gate fixtures live in `test/gates/fixtures/*.fixture` and are copied to a git-ignored `.scratch/` by the tests; they are never linted or formatted.
- Test files declare their type by suffix (ADR 0015): `.test` (unit twin of the same-named source), `.int.test`, `.pbt.test` (the only test files that import `fast-check`), `.contract.test`, `.gate.test`. Enforced by `pnpm run evidence`.
- Every source file with behavior under `packages/*/src` needs its unit twin `<name>.test.ts(x)` beside it; a suite elsewhere does not count.
- Commit messages: `type(scope): subject` with scope in `api, core, examples, server, openspec, docs, skills`.

## Experimental tools

`experimental/` is a private project for the synthetic installation replay and the MCP prototype (ADR 0014). It imports build output, ships nowhere and no package may depend on it. Its Vitest tests run in `pnpm run check`; its Gherkin suite does not: `pnpm run build && pnpm --filter modular-cli-experimental run acceptance`.
