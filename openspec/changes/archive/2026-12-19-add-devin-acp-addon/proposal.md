# Proposal

## Why

Devin ships a terminal agent whose own TUI talks to a `devin acp` child over the Agent Client Protocol (ACP). Users of modular-cli want that same agent experience inside the CLI, with its theme, shortcuts and components, instead of switching tools. `docs/ACP_WRAPPERS.md` recorded the opportunity; the visual foundation and the showcase it depended on are now archived, so the wrapper can be built.

## What Changes

- **Process port and `spawn` permission (public contract, additive).** A manifest MAY declare `permissions.spawn` (executable names). The Host offers `context.process.spawn` with piped stdio, an abort signal and audit, limited by the policy ceiling and the user's grant. Addons keep reaching effects only through ports (no `node:child_process` in addons).
- **Consent and grants for `spawn`.** Install consent shows requested executables; headless installs grant them with `--grant-spawn`. Development directories (`MODULAR_CLI_DEV_ADDONS`) receive their declared permissions within the community ceiling (never `auth`), since loading a directory explicitly is the developer's consent.
- **Agent components in `@modular-cli/tui-components` (public contract, additive):** `PromptInput` (multi-line, history, completion trigger), `Markdown`, `DiffView`, `Collapsible`. Views gain a back handler so `esc` can mean "interrupt" inside a view; `ctrl+c` stays cancel-and-exit.
- **New package `@modular-cli/agent-client` in `app/api`.** Generic ACP client: starts an agent through the process port, negotiates the protocol version, manages sessions (new, load, list, cancel), reduces session updates into a pure transcript state and renders it with the agent components. Reusable by future wrappers (Claude Code, Codex).
- **`devin` addon rewritten as an ACP wrapper (TUI only).** `devin` opens a chat that mirrors Devin's TUI: streamed messages and thoughts, tool calls with diffs and output, permission prompts, plan, modes, models and config options, slash commands, `@` mentions (file, directory, git, rule, skill, plan, conversation, terminal), continue and resume. Devin runs its own tools: the client does not offer file system or terminal capabilities.
- **BREAKING (example addon only):** `devin sessions list` over HTTP and the `baseUrl` setting are removed; sessions come from ACP.
- **Deferrable last group:** mid-turn prompts, `!` shell commands and the `_cognition.ai/output` status channel. They ship in this change if time allows, otherwise in a follow-up.

## Non-goals

- Headless mode for the wrapper, NDJSON events or changes to the `--json` envelope.
- Client-side file system or terminal capabilities for the agent.
- Devin extensions outside the scope above: megaplan, chains, share and pickup, session rename and search, multi-root workspaces, codemaps.
- Syntax highlighting inside code blocks (plain, themed code blocks only).
- Installing or updating the `devin` binary; the wrapper finds it and explains how to install it when it is missing.
- Reimplementing agent features: the agent reasons and acts, the wrapper presents and integrates.

## Capabilities

### New Capabilities
- `agent-client`: the reusable ACP client: process lifecycle, protocol negotiation, sessions, transcript state, permission requests, cancellation, mentions and the chat view.
- `devin-addon`: the `devin` addon: commands, binary discovery, configuration and the Devin-specific extensions it supports.

### Modified Capabilities
- `addon-contract`: REQ-ADDON-08 accepts `permissions.spawn`.
- `addon-ports`: REQ-PORT-01 adds the `process` port; new requirement for its semantics.
- `addon-policy`: new REQ-POL-06 (ceilings carry `spawn`); REQ-POL-04 computes effective `spawn` and grants development directories their declared permissions within the community ceiling.
- `addon-installation`: REQ-INST-07 shows and grants `spawn` (`--grant-spawn`).
- `addon-testing-kit`: REQ-TKIT-03 simulates `spawn` grants; new requirement for simulated processes.
- `tui-components`: REQ-TUI-04 adds the view back handler; REQ-TUI-05 lists the new components; new requirements for `PromptInput`, `Markdown`, `DiffView` and `Collapsible`.
- `quality-gates`: REQ-GATE-06 adds `agent-client` (depends on `sdk` and `tui-components`; addons may depend on it); new REQ-GATE-21 forbids `child_process` in addons and `agent-client`.

## Impact

- **Projects:** `app/api` (sdk, tui-components, new agent-client), `app/core` (engine policy, process adapter, install consent, embedded policy), `app/addons-examples` (devin rewritten, showcase catalog entries for the new components).
- **Public contracts:** additive changes to the SDK (`permissions.spawn`, `ProcessPort`, testing kit) and `tui-components` exports; `apiVersion` stays 1 and existing addons keep working. The manifest validator accepts a new optional field, so an addon using it needs a Host that knows it.
- **Dependencies:** `@agentclientprotocol/sdk` (agent-client), a markdown lexer and a line-diff library (tui-components), all chosen in design.
- **Tooling:** dev-link and `dev:sync-api` package lists, boundaries matrix, TypeDoc and the showcase catalog completeness test.
- **ADRs:** new ADR for the process port and `spawn` permission; new ADR for the agent-client package and the ACP wrapper approach; ADR 0001 (package boundaries) updated. GLOSSARY gains **Process port**, **Agent client**, **Agent wrapper**.
- **Risk level: critical.** It touches the public contract, trust and security (a new effect class for addons), and depends on undocumented vendor extensions. Evidence: unit and property tests for the pure parts, integration tests against a fake ACP agent, a recorded-traffic contract test against real `devin acp` output, and acceptance scenarios for the permission flow.
