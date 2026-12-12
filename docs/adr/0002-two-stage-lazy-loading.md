# 0002. Two-stage lazy loading and a single instance of shared packages

- Status: accepted
- Date: 2026-12-11

## Context

The number of installed addons grows over time, and each one can bring heavy dependencies. A CLI that imports every addon and the TUI engine (`react`, `ink`) at startup gets slower with each installed addon, even for `--help` or a headless command that needs none of it.

Addons are installed in their own npm project (the addon home). If an addon resolved its own copy of `react`, `ink`, `@modular-cli/sdk` or `@modular-cli/tui-components`, hooks would break (`Invalid hook call`), `instanceof` checks would fail and context providers would not reach addon components.

## Decision

1. **Stage 1, at boot: cached manifest data only.** The host builds the command tree from data, without importing addon or module code:
   - installed addons: `addons/manifest-cache.json` in the CLI home holds the data part of each manifest (id, `apiVersion`, commands with args and options, permissions, `commandPrefix`, `configFields`), keyed by package name, version, lockfile integrity and resolved URL, and CLI version;
   - modules and built-in addons: the same data generated at build time into the CLI release;
   - development directories: imported on every boot (no cache), to keep the author's edit-run loop simple.
   A missing or different key rebuilds only that entry (import + SDK validation); a missing or corrupt cache is rebuilt entirely without failing the command; invalid manifests are cached as invalid and not re-imported until their key changes. A manifest is still data plus lazy references (`() => import(...)`) and must not import handlers, TUI views, `react` or `ink`. `--help`, command resolution and headless argument parsing use only this data.
2. **Stage 2, on invocation: dynamic import.** The manifest module of the selected command's source is imported (for `resolveMode` and its loaders), then the handler or view of that command. The TUI engine is loaded only when TUI mode is selected.
3. **Single instance of shared packages.** Addons are installed without their peer dependencies (`--legacy-peer-deps`). The host redirects resolution of the shared packages (`@modular-cli/sdk`, `@modular-cli/tui-components`, `react`, `ink`) from the addon home and from development directories to the host's own copies through synchronous in-thread resolution hooks (`module.registerHooks`), so even an addon that bundles its own `react` renders with the host's. Addons declare these packages as `peerDependencies`.
4. **Boot cost is measured.** A gate test runs the built CLI with 20 installed addons and a warm cache, records every module it loads, and asserts: `--help` and `--version` load no addon, `react`, `ink`, `tui-components` or `tui/` code; a headless JSON command loads only the selected addon and none of the UI libraries; a TUI command loads them. `tui/` is reached from `bootstrap/` and `adapters/` only through a dynamic `import()`, enforced by the `layer-tui-lazy` boundary rule.
5. **Human tables are plain text.** Headless human output (message and table) is rendered by a pure function in the `cli` package, so a headless command never loads `ink` just to print a table.

## Consequences

- Startup time stays roughly constant as addons are added; the cost of an addon is paid only when it is used.
- A broken addon affects only its own commands, and is not re-imported on every run.
- The cache is a file format the engine owns; `addon-lifecycle` writes entries at install/update, and the engine can always rebuild it.
- Manifests become a contract: side effects in a manifest module are a defect, and the scaffolder generates manifests in the expected shape.
- Shared packages behave as peer dependencies: compatibility between an addon and the host is governed by the manifest `apiVersion` and the semver range of the SDK, not by the addon's own lockfile.
- Module resolution hooks are a sensitive area of the host and need dedicated integration tests with a packed addon fixture.

## Alternatives considered

- **Eager loading of all addons (import every manifest at boot).** Rejected: boot cost grows with installed addons, and any addon's top-level code runs on every command.
- **Declarative manifest in `package.json`.** Rejected: `resolveMode` would stop being a function and `defineAddon` would lose type checking.
- **Bundling shared packages into each addon.** Rejected: duplicates React/Ink instances and breaks hooks and context.
