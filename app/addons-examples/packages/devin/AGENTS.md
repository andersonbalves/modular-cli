# @modular-cli/addon-devin (agent guide)

Example addon. Depends only on the public packages.

**Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/tui-components`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/addon-devin run build
```
