# Proposal

## Why

Addons, modules and the engine all build on one public contract, and nothing exists yet: `app/api/packages/sdk` and `app/api/packages/tui-components` are empty after `workspace-foundation`. `engine-host`, `addon-lifecycle` and `auth-broker` cannot start until the manifest, the addon context, the ports, the failure model and the terminal design system are fixed, so the contract has to come first and be stable enough for authors outside the maintainer team.

## What Changes

- Define the addon contract in `@modular-cli/sdk`: manifest with `apiVersion: 1`, command definitions with lazy `loadHeadless`/`loadTui`, `resolveMode` and its standard helpers, command namespace rules (reserved roots, governed groups, `commandPrefix`) and declared permissions (`auth`, `env`).
- Define the failure model: `CliError` as an immutable data record (no class), seven error categories, the exit code table, the initial catalog of SDK-owned error codes, and the versioned `--json` envelope with a published JSON Schema and pure helpers that turn a command outcome into an envelope and an exit code.
- Define the ports of the addon context: `ConfigPort` (public settings only), `LoggerPort`, `TelemetryPort` (events plus addon-created spans that join the command trace) and the `AuthPort` contract (session, scopes, authenticated `fetch`). Only the contract is defined here; the broker that implements it comes in `auth-broker`.
- Provide `@modular-cli/sdk/testing` with a deterministic `createTestContext` that fakes every port, captures logs, events and spans, simulates sessions, grants and HTTP responses, and runs a command's lazy loaders without the engine.
- Build `@modular-cli/tui-components`: theme tokens and built-in palettes, keymap with reserved global shortcuts, layout, data display and input components, the addon error boundary, and `mountTui`/`renderToString` using the host's single `react`/`ink` instance.
- Keep privileged settings out of the public contract: the installed-addon list, trust policy and install policy are specified for `module-api` in `engine-host`, not exported by the SDK.
- Fix the language of user-facing text: messages and hints are PT-BR; the error `code` is the stable, machine-readable identifier, and message text is not part of the contract.
- Add a root ADR for PKCE authentication with a loopback redirect, a pluggable browser adapter and a file token store; the implementation is the new `auth-broker` change, inserted in `ROADMAP.md` after `addon-lifecycle`.

## Capabilities

### New Capabilities

- `addon-contract`: what an addon declares and how the host must interpret it: manifest, `apiVersion`, command definitions and lazy loaders, execution mode resolution, command namespace and permission declarations.
- `error-model`: the failure shape shared by addons, modules and the host: `CliError`, categories, exit codes, SDK-owned error codes and the `--json` output envelope.
- `addon-ports`: the services the host hands to an addon through its context: configuration, logging, telemetry with spans, and the authentication broker contract.
- `addon-testing-kit`: how addon authors test commands without the engine, with faked ports, captures and simulated grants, sessions and HTTP responses.
- `tui-components`: the terminal design system for addons and modules: theming, keymap, components, error boundary and TUI mounting.

### Modified Capabilities

None.

## Impact

- **Projects and packages:** `app/api` only: `packages/sdk` (new `.` and `./testing` entry points) and `packages/tui-components`. The core and addons-examples projects consume the published `-dev` prereleases through `task dev:sync-api` in later changes.
- **Public contracts:** this change creates them. Everything exported by `sdk` and `tui-components`, every SDK-owned error code, the exit code table and the envelope schema become semver-governed from `0.1.0`. There are no existing addons, so there is no compatibility impact; `apiVersion` starts at `1` with no legacy manifest shapes.
- **Dependencies:** `sdk` depends only on `neverthrow`, `ts-pattern` and `@standard-schema/spec`; `tui-components` depends on `sdk` with `react` and `ink` as peer dependencies.
- **Later changes:** `engine-host` must implement the ports, serialize the envelope with the helpers defined here, and wire an `AuthPort` that answers `AUTH/NO_SESSION` until `auth-broker` lands. `module-api` receives the privileged settings types removed from the public contract.
- **ADRs and docs:** new root ADR 0008 (PKCE loopback authentication); root ADR 0001 is refined by the exit code table and code catalog specified here; `app/api/docs/adr/0001` is followed as written; `GLOSSARY.md` gains *Error category*, *JSON envelope*, *Span* and *Token store*; `ROADMAP.md` gets the new `auth-broker` change.
- **Risk level:** critical (public contract). Mistakes here become breaking changes for third-party addons, so the export surface is guarded by a snapshot gate.
- **Non-goals:** any engine behavior (loading, Commander wiring, config files, real port implementations); the real authentication flow, token storage and mock OAuth2 server (`auth-broker`); OTLP export and propagation (`observability`); i18n catalogs (the stable `code` keeps that door open); example addons (`addon-lifecycle`).
- **References:** GLOSSARY.md (SDK, TUI components, Manifest, apiVersion, Command namespace, Permission, Grant, Auth broker, Headless mode, TUI mode); root ADRs 0001, 0002, 0005, 0006, 0007; `app/api/docs/adr/0001-package-boundaries.md`.
