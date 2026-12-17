# @modular-cli/module-api (agent guide)

Privileged module contract. Contract-only: types and the `MASKED_SECRET` constant, no behavior.

**Allowed dependencies:** `@modular-cli/sdk`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Rules

- Modules depend on this package, never on `engine`; the engine implements the ports and hands a `ModuleContext` only to packages the policy lists as modules and loaded from the release (REQ-MOD-01).
- Admin write operations are declared here and return `INTERNAL/NOT_IMPLEMENTED` until `addon-lifecycle`; add new ports here first, then implement them in the engine.

## Commands

```sh
pnpm --filter @modular-cli/module-api run build   # from app/core
```

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
