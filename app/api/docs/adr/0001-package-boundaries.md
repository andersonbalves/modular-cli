# 0001. Package boundaries of the api project

- Status: accepted
- Date: 2026-12-11

## Context

The api project holds the only packages addon authors are allowed to depend on. Everything published here is a public contract: changes affect addons the maintainer team does not control. The project follows Flow-First FCIS, but most of its content is contracts and pure helpers rather than use-case flows.

## Decision

The project contains two published packages:

| Package | Folder | Role |
| :--- | :--- | :--- |
| `@modular-cli/sdk` | `packages/sdk` | Addon contract: manifest and `apiVersion`, `AddonContext`, command definitions, ports (logger, telemetry, config, auth broker), permissions, `CliError` and exit codes, `Result` helpers, Standard Schema boundary decoding. A `@modular-cli/sdk/testing` entry point provides `createTestContext` so addons can be tested without the engine. |
| `@modular-cli/tui-components` | `packages/tui-components` | Terminal design system for addons and modules: Ink components, global keymap, theme tokens and error boundary. |
| `@modular-cli/agent-client` | `packages/agent-client` | ACP client for addons that wrap a coding agent: connection over the process port, session controller, transcript reducer and `AgentChatView` (root ADR 0023). |

Rules:

1. **`sdk` is contract-only.** It holds types and pure, synchronous helpers. It performs no I/O, reads no environment and has no runtime dependencies beyond `neverthrow`, `ts-pattern` and `@standard-schema/spec`.
2. **`tui-components` depends only on `sdk`.** `react` and `ink` are `peerDependencies`, so the host provides the single instance (root ADR 0002). UI state transitions live in pure `*.state.ts` modules, separate from Ink views.
3. **`agent-client` depends only on `sdk` and `tui-components`** (plus `@agentclientprotocol/sdk`; `react` and `ink` as peers). It is a regular dependency of the addon, bundled in its install, not a Host-provided peer.
4. **No package imports anything from the core project.** The dependency direction is always core -> api.
5. **Every package follows semver.** A breaking change to an exported type, a `CliError` code, an exit code or the manifest shape is a major version and requires an `apiVersion` assessment.
6. **Naming.** The contract package is called `sdk`, not `domain`, so it does not collide with the `src/domain/` layer that every FCIS project (including each addon) has.

## Consequences

- Addon authors depend on `sdk` and `tui-components`; an agent wrapper adds `agent-client`.
- The public export surface of `sdk` is guarded by a snapshot gate (root ADR 0007).
- Anything that needs I/O or privileged access belongs in the core project, not here.

## Alternatives considered

- **One package with components included.** Rejected: addons without a TUI would pull `react`/`ink` peer requirements.
- **Name the contract package `domain` or `api`.** Rejected: `domain` collides with the FCIS layer name; `api` is ambiguous with the project name.
