# @modular-cli/engine (agent guide)

Platform implementation, full FCIS. Never imports `cli` or modules.

**Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`. Enforced by `pnpm run boundaries` (imports and declared dependencies).

## Layout and rules

- `domain/` is pure and total (decoders never throw; policy, trust, effective permissions, reconciliation, cache planning, command tree, outcome normalization). `application/<flow>/` holds the flows with `<name>.flow.mmd` and `README.md` (keep them in sync with the code and the spec requirement ids). `adapters/outbound/` does the I/O behind the ports in `ports.ts`.
- Lazy composition (ADR 0011, REQ-GATE-11): concrete adapters behind module ports (npm, manifest inspector, scaffold, session, installation, lifecycle store) are built by `bootstrap/deferred-providers.ts` and arrive as `deps.providers` (`AdapterProviders` in `ports.ts`). Migrated code (`application/addons/flows/{install,prepare,commit}/`, `addon-admin.ts`, `prepared-handles.ts`, `unexpected-failure.ts`, `abort-prepared.ts`, `application/diagnostics/`, `application/admin-reads/`) may reference adapters by type only; `composition-lazy-adapters` in `pnpm run boundaries` fails a static import, dynamic import or re-export of `adapters/outbound/` there, following re-export chains. Tests are exempt, but colocated tests still obey the layer rules: a test that needs `bootstrap/` lives in `test/`.
- Flow directories and naming (REQ-GATE-12, REQ-GATE-17): every flow uses unique `<name>.flow.ts` and `<name>.flow.mmd` filenames (`flow-naming` rejects generic or duplicate names). All six addon flows (`application/addons/flows/{install,prepare,commit,addon-update,rollback,uninstall}/`) and `application/diagnostics/query/` are listed in `migratedFlows` (`boundaries.config.ts`) and checked by `flow-navigation`.
- Outbound adapters are grouped by capability: `adapters/outbound/{filesystem,registry,inspection,auth,telemetry,self}/`; only `config-port.ts` and `shared-instance-hooks.ts` stay at the root of `adapters/outbound/`.
- Only `adapters/` may touch `process`, the file system, the clock or randomness; `test/create-engine.int.test.ts` enforces it.
- The engine takes every effect as a port (`createEngine(deps)`); tests use the in-memory adapters in `test/support/`.
- Writes to the CLI home are atomic (temp file + rename) and serialized by process-held OS advisory locks in total order (`addons` → `config` → `secrets`) on stable lock files (`adapters/outbound/filesystem/lock-file.ts`). Staged addon mutations use `addons/generations/<n>/`, `addons/current`, shared/exclusive generation leases, and an idempotent commit journal (`locks/addons.journal`) that covers state, cache and secret deletions. Boot stays read-only and fails closed when a pending journal is present.
- `config.yaml` is user-owned and modified only through targeted comment-preserving YAML edits (`yaml-editor.ts`) under the `config` lock, or backed up by `config reset`. Secrets go exclusively to `state/secrets.json` (mode `0600`) under `config` → `secrets`. Trust is computed each run; nothing in the CLI home changes the policy.
- Known SDK gaps handled host-side: the `secret` flag of `ConfigField` is read from the raw manifest (`secretFlagsOf`), and `context.signal` is attached at run time (`HostContext`).

## Commands

```sh
pnpm --filter @modular-cli/engine run build
pnpm exec vitest run packages/engine         # from app/core
```

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
