# @modular-cli/cli (agent guide)

Entry shell (bin `modular-cli`): bootstrap and wiring only; no business rules.

**Allowed dependencies:** every package of the project (wiring). Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/cli run build
```
