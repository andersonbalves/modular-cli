# Design

## Context

`workspace-foundation` gives `app/core` its packages, gates and the Verdaccio flow; `sdk-foundation` gives the contract, the envelope helpers and `tui-components`. `app/core/docs/adr/0001-package-boundaries.md` fixes the roles: `cli` is wiring only, `engine` is the FCIS implementation, `module-api` is contract-only, modules never import `engine`. Root ADRs 0002 (lazy loading, refined here by the manifest cache), 0004 (CLI home, refined here by the ownership split), 0005 (telemetry, recorder only here) and 0009 (policy, new) apply. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- Boot cost independent of the number of installed addons (REQ-CMD-10).
- Every trust and permission decision is a pure function of data the host controls.
- One code path for addons and modules; modules differ only by the context they receive.

**Non-Goals:**

- Any write to `state/`, `config.yaml` or the addon home besides the manifest cache (writes come with `addon-lifecycle`).
- Measuring boot in milliseconds as a gate (machine-dependent); the gate is "nothing extra is loaded".

## Decisions

### D1. Package layout

```
packages/module-api/src/domain/
  module-context.ts  addon-admin-port.ts  settings-admin-port.ts  policy-view.ts

packages/engine/src/
  domain/
    policy/       policy.ts, validate-policy.ts, compute-trust.ts, effective-permissions.ts
    discovery/    source.ts, cache-entry.ts, plan-cache.ts, reconcile-installed.ts, command-tree.ts
    home/         cli-home-layout.ts, decode-config.ts, decode-state.ts, decode-secrets.ts, warnings.ts
    execution/    addon-settings.ts, normalize-outcome.ts
    telemetry/    ids.ts, span-record.ts
  application/
    boot/         boot.flow.ts, flow.mmd, README.md
    run-command/  run-command.flow.ts, flow.mmd, README.md
    admin-reads/  list-addons.ts, settings-view.ts
  adapters/outbound/
    fs-cli-home.ts          reads, atomic write (tmp + rename), stale tmp cleanup
    addon-home-reader.ts    package.json + package-lock.json
    manifest-importer.ts    import() of a package entry / dev directory
    shared-instance-hooks.ts module.registerHooks redirect (D6)
    recorder.ts             in-memory spans/logs with AsyncLocalStorage
    stderr-logger.ts  auth-unavailable.ts  config-port.ts
  ports.ts                  PolicySourcePort, ClockPort, HomePaths
  index.ts                  createEngine(deps)

packages/cli/src/
  bin.ts                    process entry: signals, last-resort handlers
  domain/                   execution-env.ts, render-human.ts, group-selector.ts (pure, D9)
  bootstrap/                create-cli.ts (wiring), wire.ts (shared-instance hooks anchored at import.meta.url), embedded-policy.ts, run-process.ts
  adapters/inbound/commander/  build-program.ts, ptbr-labels.ts, global-flags.ts
  adapters/outbound/        write-output.ts (the only writer to stdout/stderr, D9)
  tui/                      root-shell/, group-selector/, command-host/, launch-tui.ts (stage 2 only)
```

`tui/` is reachable from `bootstrap/` only through a dynamic `import()` of `launch-tui.ts`; a boundary rule forbids static imports from `adapters/inbound/commander/` and `bootstrap/` into `tui/`.

### D2. Boot pipeline

```mermaid
flowchart TD
  A[/argv, env, cwd/] --> E1[E: resolve CLI home, ensure dirs]
  E1 -- fails --> F1[F: INTERNAL/CLI_HOME_UNAVAILABLE]
  E1 --> E2[E: read config.yaml, state/addons.json, addons lockfile, manifest-cache.json, policy source]
  E2 --> P1[P: decode config and state -> settings + warnings]
  E2 --> P2[P: validate policy]
  P2 -- invalid --> F2[F: INTERNAL/INVALID_POLICY]
  P1 --> P3[P: reconcile lockfile x state -> installed list + warnings]
  P2 --> P3
  P3 --> P4[P: plan cache: keep / rebuild per entry]
  P4 --> D1{entries to rebuild?}
  D1 -- yes --> E3[E: import manifest of each stale package]
  E3 --> P5[P: validate with SDK -> valid entry or invalid entry with code]
  P5 --> E4[E: write manifest-cache.json atomically]
  D1 -- no --> P6
  E4 --> P6[P: build sources: modules, built-ins, installed, dev dirs]
  P6 --> P7[P: trust tier + effective permissions per source]
  P7 --> P8[P: command tree + path conflicts -> warnings]
  P8 --> O[/BootResult: tree, sources, settings, warnings/]
```

Modules and built-in catalog addons resolve from the host's own `node_modules` and are part of the CLI release, so their manifest data is computed at build time into a generated `builtin-manifests.json` inside `cli` (same shape as a cache entry), and they never need a runtime cache entry. Development directories are imported on every boot (D7).

### D3. Command execution pipeline

```mermaid
flowchart TD
  I[/selected entry, raw input, ExecutionEnv/] --> E1[E: import manifest module of the source]
  E1 -- fails / path missing --> F1[F: INTERNAL/ADDON_LOAD_FAILED + invalidate entry]
  E1 --> P1[P: resolveMode or headless]
  P1 --> D1{tui and loadTui?}
  D1 -- yes --> E2[E: import launch-tui, mount view in AddonErrorBoundary]
  D1 -- no --> E3[E: build context, open command span, loadHeadless + execute with abort signal]
  E3 -- throws / rejects / non-CliError --> F2[F: INTERNAL/UNEXPECTED_FAILURE + audit event]
  E3 --> P2[P: normalize outcome]
  F2 --> P2
  P2 --> D2{--json?}
  D2 -- yes --> P3[P: SDK toEnvelope + exit code]
  D2 -- no --> P4[P: render human text]
  P3 --> E4[E: write stdout/stderr, end span, exit code]
  P4 --> E4
  E2 --> E4
```

### D4. Manifest cache format

```json
{
  "schemaVersion": 1,
  "cliVersion": "0.1.0",
  "entries": {
    "@acme/skills": {
      "key": { "version": "1.2.0", "integrity": "sha512-...", "resolved": "https://registry/..." },
      "status": "valid",
      "manifest": { "id": "skills", "apiVersion": 1, "description": "...", "commandPrefix": "skills",
                    "commands": [{ "path": ["skills", "list"], "summary": "...", "args": [], "options": [] }],
                    "permissions": { "env": ["GITHUB_TOKEN"] }, "configFields": [] }
    },
    "@acme/broken": { "key": { "...": "..." }, "status": "invalid", "error": "UNSUPPORTED_API_VERSION" }
  }
}
```

`plan-cache.ts` is a pure diff between the installed list (from the lockfile) and the entries: same key and same `cliVersion` → keep; otherwise → rebuild; entries for packages no longer installed → drop. `resolved` is in the key because trust depends on the registry host.

- *Alternative:* a cache per package file. Rejected: more files to keep consistent, and one atomic file is enough for tens of addons.

### D5. Policy as data behind a port

`PolicySourcePort.load(): Result<unknown, CliError>` returns raw data; `validate-policy.ts` decodes it (so a remote adapter later gets the same validation). `cli/bootstrap/embedded-policy.ts` exports the production policy (including per-catalog-entry `installScripts`, consumed by `addon-lifecycle`); a unit test in `cli` validates it, so an invalid policy cannot be released (REQ-POL-02). Trust and permission functions are total, pure and property-tested (monotonic: effective ⊆ declared ∩ ceiling).

### D6. Single instance through resolution hooks

`module.registerHooks` (synchronous) redirects the shared specifiers and their subpaths when the importing module's URL is under the addon home or a development directory, resolving them with a `require` anchored at the `cli` package. Installed once, before any addon import. The cached resolution map is per process.

### D7. Development directories

`MODULAR_CLI_DEV_ADDONS` is read in `cli/bootstrap` and passed to the engine as data. Each directory is imported on every boot (no cache), registered as `origin: local`, trust `community`, subject to `allowCommunityAddons`. This keeps the edit-run loop of addon authors free of cache invalidation.

### D8. Context and ports

- `ConfigPort`: reads from the boot snapshot (no file I/O per call); secrets merged for keys declared `secret: true`; addon schema decoded lazily via `loadConfigSchema` on the first `getAddonSettings()`.
- `LoggerPort`: `stderr-logger` writes when `--verbose`; every record also goes to the recorder with the active span id.
- `TelemetryPort`: `recorder.ts` keeps spans and events in memory with `AsyncLocalStorage` for parenting; ids from `node:crypto` random bytes behind a port so tests inject deterministic ids. `observability` adds the outbox sink without changing the port.
- `AuthPort`: `auth-unavailable.ts` (REQ-EXEC-05).
- Audit events for denied permissions are recorded once per (addon, permission) per run.

### D9. Output

`write-output.ts` is the only writer to stdout/stderr for command results. JSON mode buffers nothing but the envelope; warnings collected during boot are flushed to stderr before the result, prefixed `⚠`. Human tables are rendered by a pure plain-text function in `cli` (`domain/render-human.ts`), so no headless command, with or without a table, loads `ink`; stricter than the first plan of using `renderToString`.

- *Alternative:* plain-text table renderer to keep `ink` out of all headless runs. Rejected for now: one table implementation; revisit if the boot gate shows cost.

### D10. Acceptance harness

`app/core/acceptance` runs the built CLI as a child process with a temporary CLI home. Fixture addons live in `acceptance/fixtures/addons/*`, are published to Verdaccio under a fixture scope during setup and installed into the temporary addon home with the system npm, so origin, `resolved` and integrity are real. A non-published entry `acceptance/support/modular-cli-test.mjs` calls `createCli` with a fixture policy (the fixture scope in the catalog, `localhost:48873` trusted); the published `cli` package exposes `createCli` but ships only the embedded policy in `bin.ts`, so REQ-POL-01 holds for users.

## Failure mapping

| Failure | Category / code | Exit | PT-BR message (hint) | `--json` |
| :--- | :--- | :--- | :--- | :--- |
| Unknown command or option, missing argument | VALIDATION / INVALID_USAGE | 2 | Commander PT-BR text (`Execute com --help.`) | `source: host` |
| CLI home not writable | INTERNAL / CLI_HOME_UNAVAILABLE | 1 | `Não foi possível usar o diretório da CLI em <path>.` (`Verifique permissões ou defina MODULAR_CLI_HOME.`) | `details.path` |
| Embedded policy invalid | INTERNAL / INVALID_POLICY | 1 | `A política da CLI é inválida.` (`Reinstale ou atualize a CLI.`) | — |
| Stage 2 import fails / path gone | INTERNAL / ADDON_LOAD_FAILED | 1 | `Não foi possível carregar o addon <pkg>.` (`Reinstale o addon.`) | `details.package` |
| Addon section fails its schema | VALIDATION / INVALID_ADDON_SETTINGS | 2 | `Configuração inválida para <addon>: <issues>` (`Corrija com modular-cli config.`) | `details.addon` |
| Handler/view throws or bad error shape | INTERNAL / UNEXPECTED_FAILURE | 1 | `Erro inesperado em <source>.` | redacted |
| Host bug | INTERNAL / UNEXPECTED_FAILURE | 1 | `Erro inesperado na CLI.` | `source: host` |
| Auth not granted / no broker | AUTH / CAPABILITY_DENIED, NO_SESSION | 3 | SDK messages | — |
| Ctrl+C | CANCELLED / OPERATION_CANCELLED | 130 | `Operação cancelada pelo usuário.` | — |
| Admin write before addon-lifecycle | INTERNAL / NOT_IMPLEMENTED | 1 | `Operação ainda não disponível.` | — |

Warnings (never change the exit code, always stderr): invalid `config.yaml` value or syntax, unknown `cli` key, cache rebuilt from invalid file, addon skipped (with its code), path conflict, orphan state entry, state from a newer CLI, secrets file permissions, development directories ignored.

## Lazy-loading impact

- Stage 1 loads: `cli` bootstrap and commander adapter, `engine` (domain, boot flow, fs adapters), `sdk` main entry, `commander`, `yaml`, `builtin-manifests.json`, `manifest-cache.json`. No addon or module code, no `react`/`ink`/`tui-components`, no `tui/`.
- Stage 2 loads: the selected source's manifest module and chosen loader; `tui/launch-tui.ts` + `react`/`ink`/`tui-components` only in TUI mode or for table rendering.
- Gate: an integration test runs the built CLI with a `--import` preload that records every loaded URL and asserts the lists above for `--help`, `--version`, a headless JSON command and a TUI command (`--simulate-tui`).

## Test strategy

- **Unit:** decoders for config/state/secrets/cache/policy (each warning), plan-cache diff, reconciliation, command tree conflicts, execution env, outcome normalization, human rendering, PT-BR Commander labels.
- **Property (fast-check):** effective permissions ⊆ declared ∩ ceiling and community `auth` always false; trust never `official` outside catalog or from tarball/untrusted host; plan-cache idempotent (planning after applying a plan keeps everything); decoders never throw on arbitrary input; conflict resolution independent of addon install order except by discovery order.
- **Integration (temp CLI home):** atomic write under concurrent writers (two child processes), interrupted write leaves original, stale tmp cleanup, secrets mode warning, cache rebuild from corrupt file, shared-instance hooks with a packed fixture addon bundling its own `react`, module-load gate (lazy-loading impact).
- **Acceptance (Cucumber, PT-BR, D10):** features `ajuda-e-versao.feature`, `saida-json.feature`, `codigos-de-saida.feature`, `cancelamento.feature`, `descoberta-de-addons.feature`, `cache-de-manifestos.feature`, `politica-e-permissoes.feature`, `cli-home.feature`, `rede-de-seguranca.feature`, tagged `@REQ-<AREA>-NN`, including `@REQ-ERR-08`, `@REQ-ERR-09`, `@REQ-ADDON-03` deferred by `sdk-foundation`.

## FCIS exceptions

- `cli/bin.ts` installs process-wide handlers (`SIGINT`, `uncaughtException`, `unhandledRejection`) outside `bootstrap/`: they must exist before any import that could fail.
- `recorder.ts` holds mutable in-memory state for the run; it is an outbound adapter, and the span/record shapes and id formatting it uses are pure in `domain/telemetry/`.

## Risks / Trade-offs

- [`module.registerHooks` is still evolving in Node.js] → pinned Node 26; dedicated integration test with a packed fixture; fallback to `module.register` (async hooks) documented in the flow README.
- [Cache key misses a change (e.g. npm rewrites a package without version change)] → integrity is in the key; `MODULAR_CLI_REBUILD_CACHE=1` forces a rebuild for support cases.
- [Importing a stale manifest at boot runs addon top-level code in the host] → only when its key changed; `addon-lifecycle` will import in a child process at install, so boot rebuilds become rare.
- [Rendering human tables loads `ink` in headless mode] → avoided: tables are plain text rendered by a pure function; measured by the module-load gate.
- [Warnings noise on every run for a persistent problem] → each warning names the fix; cache stores invalid entries so a broken addon is not re-imported.
- [Acceptance harness uses a test-only entry] → it calls the same `createCli` as `bin.ts`; only the policy differs, and a unit test asserts `bin.ts` passes the embedded policy.

## Migration Plan

New host; nothing to migrate. Root ADRs 0002 and 0004 are updated in place (not yet implemented). `docs/ARCHITECTURE.md` and `docs/CLI_STRUCTURE.mmd` are rewritten for the package names and boot flow. Rollback: none needed before the first release.
