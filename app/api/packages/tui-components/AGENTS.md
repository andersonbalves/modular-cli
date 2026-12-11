# @modular-cli/tui-components (agent guide)

Terminal design system (Ink). `react` and `ink` are peer dependencies. UI state lives in pure `*.state.ts` modules.

**Allowed dependencies:** `@modular-cli/sdk`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/tui-components run build
```
