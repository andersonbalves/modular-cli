# api (agent guide)

Public, stable contracts for addon authors: `@modular-cli/sdk` and `@modular-cli/tui-components`. The only project addons may depend on.

Publishes `-dev` prereleases to the local registry with `task api:publish:dev` (or root `task dev:sync-api`, which also updates `core` and `addons-examples`). Never import from `app/core`.

## Commands (run inside this directory)

```sh
pnpm install            # dependencies (local registry must be running: `task registry:up` at the repository root)
pnpm run build
pnpm run check          # every gate; the same checks the Git hooks run
pnpm run test
pnpm run evidence       # test evidence per source file (--list shows all; evidence.config.ts)
pnpm run boundaries     # layer and package boundaries (scripts/boundaries.ts, boundaries.config.ts)
```

## Rules

- This directory is an independent project: install, build and check using only files inside it.
- Layout per package: `src/{domain,application,adapters/{inbound,outbound},bootstrap}` plus optional `src/tui`. `domain/` and `*.state.ts` are pure: no I/O, clock, randomness, `process`, `console`, `react` or `ink` (oxlint guards and `new Date()` check in `scripts/boundaries.ts`).
- Gate fixtures live in `test/gates/fixtures/*.fixture` and are copied to a git-ignored `.scratch/` by the tests; they are never linted or formatted.
- Test files declare their type by suffix (ADR 0015): `.test` (unit twin of the same-named source), `.int.test`, `.pbt.test` (the only test files that import `fast-check`), `.contract.test`, `.gate.test`. Enforced by `pnpm run evidence`.
- Every source file with behavior under `packages/*/src` needs its unit twin `<name>.test.ts(x)` beside it; a suite elsewhere does not count.
- Commit messages: `type(scope): subject` with scope in `api, core, examples, server, openspec, docs, skills`.
