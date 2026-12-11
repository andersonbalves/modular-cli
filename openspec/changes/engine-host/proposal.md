# Proposal

## Why

`sdk-foundation` fixes the contract, but nothing runs it: there is no `modular-cli` binary, no command tree, no place where manifests become commands and ports become real. `addon-lifecycle`, `auth-broker`, `runtime-distribution` and `observability` all extend a running host, so the host (boot, discovery, policy, execution and the privileged module contract) has to exist first, with the boot cost independent of the number of installed addons.

## What Changes

- Create the `modular-cli` executable in `@modular-cli/cli`: bootstrap and wiring, Commander program with PT-BR help, global flags, root TUI shell when run without arguments in a TTY, human and `--json` output using the SDK envelope helpers, exit codes, signal handling and the top-level safety net.
- Implement in `@modular-cli/engine` the two-stage loading of root ADR 0002 refined by a **manifest cache**: stage 1 builds the command tree from `addons/manifest-cache.json` without importing addon code; stage 2 imports only the selected addon's manifest and loader. The engine validates, invalidates per entry (package, version, integrity, CLI version) and rebuilds the cache when missing or corrupt.
- Discover command sources in a fixed order: modules, built-in catalog addons, installed addons (from the addon home lockfile reconciled with `state/addons.json`), and development directories from `MODULAR_CLI_DEV_ADDONS`.
- Enforce a single instance of `@modular-cli/sdk`, `@modular-cli/tui-components`, `react` and `ink` for code loaded from the addon home and development directories.
- Implement the **CLI home** layout split by owner: user-owned `config.yaml` (preferences and per-addon sections only, read-only for the host), CLI-owned `state/` (`addons.json`, `secrets.json`), npm-owned `addons/`, plus `auth/`, `locks/` and `outbox/`. Reading never requires a lock; files are replaced atomically by writers.
- Introduce the **addon policy** embedded in the CLI source behind a `PolicySourcePort`: catalog (official and built-in packages with a permission ceiling), trusted registries, `allowAddonInstall`, `allowCommunityAddons` and the community ceiling (`auth: false`). Trust tier is computed on every run, never stored; effective permissions = declared ∩ ceiling ∩ user grant (grant required only for community).
- Build each addon's context with real ports: `ConfigPort` (allowlisted env, public settings, own section and secrets), `LoggerPort` (stderr with `--verbose`), `TelemetryPort` backed by an in-process recorder with span parenting (export arrives in `observability`), and an `AuthPort` that answers `AUTH/CAPABILITY_DENIED` or `AUTH/NO_SESSION` until `auth-broker`.
- Define `@modular-cli/module-api`: the module context extending `AddonContext` with administration ports (`addons`, `settings`, `policy`). This change specifies every operation and implements the read operations; write operations are implemented in `addon-lifecycle`.
- Start the PT-BR Gherkin suite in `app/core/acceptance`, including the envelope and exit code scenarios deferred by `sdk-foundation`.
- Update root ADRs 0002 (manifest cache) and 0004 (CLI home ownership split) and add root ADR 0009 (embedded addon policy behind a policy source port).

## Capabilities

### New Capabilities

- `command-dispatch`: how the CLI turns argv into a command execution: command tree, global flags, help, root shell, execution mode, human and JSON output, exit codes and cancellation.
- `addon-discovery`: where command sources come from, the manifest cache and its invalidation, stage 2 loading, reconciliation of installed packages with CLI state, and the single instance of shared packages.
- `addon-policy`: the policy source, trust tier computation and effective permission calculation.
- `cli-home`: the CLI home location, layout, file ownership and formats, configuration validation and the consistency rules for concurrent readers.
- `addon-execution`: the context and ports an addon receives at run time and the safety net around its code.
- `module-contract`: the privileged module context and its administration ports.

### Modified Capabilities

None (the capabilities from `workspace-foundation` and `sdk-foundation` are not changed).

## Impact

- **Projects and packages:** `app/core`: `packages/cli`, `packages/engine`, `packages/module-api`, `acceptance/`. No module is implemented here (`addon-manager` and `config-manager` come in `addon-lifecycle`). Consumes `@modular-cli/sdk@dev` and `@modular-cli/tui-components@dev` through `task dev:sync-api`.
- **Public contracts:** no change to `sdk` or `tui-components`. `module-api` is a new internal contract (not available to addons). The CLI home file formats become a compatibility surface between CLI versions (self-update keeps `state/` and `config.yaml`).
- **Behavior for addon authors:** permissions above the catalog ceiling are denied and audited even for official addons; `config.yaml` can no longer raise privileges (trusted registries and install policy moved to the policy).
- **Dependencies:** `commander`, `yaml` (comment-preserving reads), `react` and `ink` (host copies), Node.js 26 module resolution hooks. Node and npm come from the system until `runtime-distribution`.
- **ADRs and docs:** root ADRs 0002 and 0004 updated and root ADR 0009 added while writing this change; `docs/ARCHITECTURE.md` and `docs/CLI_STRUCTURE.mmd` updated for the new package names and boot flow; `GLOSSARY.md` gains *Manifest cache*, *Policy*, *Permission ceiling*, *Policy source*, *CLI state*; `ROADMAP.md` status.
- **Risk level:** critical (trust and permissions, untrusted input from manifests, config and the addon home, concurrent processes over the CLI home).
- **Non-goals:** install, update, uninstall, grants and `config set` (`addon-lifecycle`); real authentication (`auth-broker`); bundled runtime, launcher and self-update (`runtime-distribution`); outbox, OTLP export and `fetch` instrumentation (`observability`); user themes from `themes/`; remote policy server.
- **References:** GLOSSARY.md (Host, Engine, Module API, Module, Manifest, Catalog, Trust tier, Origin, Permission, Grant, CLI home, Addon home, Headless mode, TUI mode); root ADRs 0001, 0002, 0004, 0005, 0008, 0009; `app/core/docs/adr/0001-package-boundaries.md`.
