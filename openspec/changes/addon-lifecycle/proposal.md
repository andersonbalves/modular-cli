# Proposal

## Why

After `engine-host` the CLI runs whatever is already in the addon home, but users cannot install, update or remove addons, review what they granted, or change settings without editing files by hand, and authors have no starting point for a new addon. These are the operations that write to the CLI home, so they carry the trust, consent and consistency risks the earlier changes prepared for.

## What Changes

- Implement the `addon-manager` module: `addon install`, `addon update`, `addon uninstall`, `addon rollback`, `addon list`, `addon enable`, `addon disable`, `addon permissions`, and `init addon`.
- Install and update are a **staged transaction**: resolve a compatible version (highest version matching the requested range whose `@modular-cli/sdk` peer range accepts the host SDK), install into a new addon home generation (`addons/generations/<n>/`) with `--ignore-scripts`, inspect the manifest in a child process, compute trust and effective permissions, obtain consent, then commit by atomically replacing the `addons/current` pointer (the previous generation is kept for rollback), and write state and cache entries.
- Install scripts never run, except `npm rebuild` for the packages listed in the catalog entry's `installScripts` of an `official` addon.
- npm runs with the user's own npm configuration (registry and authentication); `--registry <url>` overrides it per operation. Trust still depends only on the lockfile `resolved` host.
- Consent: the TUI shows trust tier, origin, declared and effective permissions; headless community installs require `--trust` and `--grant-env` for each environment variable.
- Serialize writers with process-held OS locks in `locks/`; safely reuse stale metadata and retain generations while readers hold leases.
- Implement the `config-manager` module: `config show`, `config get`, `config set` (targeted YAML edit preserving comments), `config addon <id>` (view and set, secrets to `state/secrets.json`), `config reset`.
- Implement the module-api write operations declared in `engine-host` (they no longer answer `NOT_IMPLEMENTED`).
- Rewrite `app/addons-examples` packages `skills` and `devin` on the new contract and add them to the development catalog; acceptance tests install and update them from Verdaccio.
- Add `.user/.npmrc` (scope `@modular-cli` → Verdaccio) and set `NPM_CONFIG_USERCONFIG` in `task cli`.
- Add core ADR 0002 (staged addon install) and the `installScripts` field to root ADR 0009.

## Capabilities

### New Capabilities

- `addon-installation`: install, update, uninstall and rollback of addons: version resolution, staged transaction, install scripts, consent, locking and failure recovery.
- `addon-administration`: listing addons and managing their enabled state and grants after installation.
- `configuration-management`: reading and changing user preferences, per-addon settings and secrets from the CLI.
- `addon-scaffolding`: generating a new addon project from the CLI.

### Modified Capabilities

- `module-contract`: write operations of the administration ports become implemented instead of answering `NOT_IMPLEMENTED` (capability introduced by `engine-host`).

## Impact

- **Projects and packages:** `app/core`: `packages/modules/addon-manager`, `packages/modules/config-manager`, `packages/engine` (installer, npm client, lock, state and secrets writers, YAML editor, write operations of `module-api`), `packages/cli` (module wiring, development catalog), `acceptance/`. `app/addons-examples`: `packages/skills`, `packages/devin`. Repository root: `.user/.npmrc`, root `Taskfile.yml` (`cli` task).
- **Public contracts:** none in `sdk`/`tui-components`. Addon authors get documented rules: no install scripts, peer dependency on `@modular-cli/sdk` defines compatibility, `--legacy-peer-deps` install.
- **CLI home:** first writers of `addons/` (generations and `current` pointer; refines the layout from `engine-host` and root ADR 0004), `state/addons.json`, `state/secrets.json`, `config.yaml` (targeted edits only) and `locks/`.
- **Dependencies:** user-installed npm (system) until `runtime-distribution`; `yaml` document API for comment-preserving edits.
- **ADRs and docs:** new `app/core/docs/adr/0002-staged-addon-install.md`; root ADR 0009 gains `installScripts`; `docs/ADDON_DISTRIBUTION.md` rewritten (PT-BR); `GLOSSARY.md` gains *Staging*, *Install scripts allowlist*, *Consent*; `ROADMAP.md` status.
- **Risk level:** critical (code from third parties lands on the user's machine; trust, consent, concurrent processes and interrupted operations over the CLI home).
- **Non-goals:** login and the registry token from the auth broker (`auth-broker`); bundled npm (`runtime-distribution`); telemetry export of install events (`observability`); a remote catalog or policy server; installing from local directories (development directories stay the only local path).
- **References:** GLOSSARY.md (Addon home, Catalog, Trust tier, Origin, Permission, Grant, Module); root ADRs 0001, 0002, 0004, 0009; `app/core/docs/adr/0001-package-boundaries.md`.
