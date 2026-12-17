# @modular-cli/sdk (agent guide)

Public addon contract. Contract-only: types and pure, synchronous helpers; no I/O, no environment reads.

**Allowed dependencies:** no `@modular-cli` package. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/sdk run build
```

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
