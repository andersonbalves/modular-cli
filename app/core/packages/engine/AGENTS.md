# @modular-cli/engine (agent guide)

Platform implementation, full FCIS. Never imports `cli` or modules.

**Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Layout and rules

- `domain/` is pure and total (decoders never throw; policy, trust, effective permissions, reconciliation, cache planning, command tree, outcome normalization). `application/<flow>/` holds the flows with `flow.mmd` and `README.md` (keep them in sync with the code and the spec requirement ids). `adapters/outbound/` does the I/O behind the ports in `ports.ts`.
- Only `adapters/` may touch `process`, the file system, the clock or randomness; `test/create-engine.test.ts` enforces it.
- The engine takes every effect as a port (`createEngine(deps)`); tests use the in-memory adapters in `test/support/`.
- Writes to the CLI home are atomic (temp file + rename) and serialized by process-held OS advisory locks in total order (`addons` → `config` → `secrets`) on stable lock files (`adapters/outbound/filesystem/lock-file.ts`). Staged addon mutations use `addons/generations/<n>/`, `addons/current`, shared/exclusive generation leases, and an idempotent commit journal (`locks/addons.journal`) that covers state, cache and secret deletions. Boot stays read-only and fails closed when a pending journal is present.
- `config.yaml` is user-owned and modified only through targeted comment-preserving YAML edits (`yaml-editor.ts`) under the `config` lock, or backed up by `config reset`. Secrets go exclusively to `state/secrets.json` (mode `0600`) under `config` → `secrets`. Trust is computed each run; nothing in the CLI home changes the policy.
- Known SDK gaps handled host-side: the `secret` flag of `ConfigField` is read from the raw manifest (`secretFlagsOf`), and `context.signal` is attached at run time (`HostContext`).

## Commands

```sh
pnpm --filter @modular-cli/engine run build
pnpm exec vitest run packages/engine         # from app/core
```
