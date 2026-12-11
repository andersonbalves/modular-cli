# @modular-cli/engine (agent guide)

Platform implementation. Full FCIS project. Never imports `cli` or modules.

**Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/engine run build
```
