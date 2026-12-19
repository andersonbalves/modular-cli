# Proposal

## Why

`add-devin-acp-addon` put the whole ACP client (process handshake, sessions, transcript, permissions, mentions and the chat view with its layout) in `@modular-cli/agent-client`, a package of the public API. The API then owns an agent's protocol and screen design: every new agent or layout need turns into a gatekeeping request to the API, and addon authors lose freedom. The API should supply capabilities (the process port, the spawn grant) and generic visual building blocks; protocol, flow and layout belong to addons.

## What Changes

- **BREAKING (unreleased API):** remove `@modular-cli/agent-client` from `app/api`. It was only published as `-dev` builds by this same PR; no released addon depends on it.
- Add `@modular-cli/acp-kit` in `app/addons-examples/packages/acp-kit`: an example library (not an addon, no manifest) holding the ACP client and chat view, moved as is. It depends on `@modular-cli/sdk`, `@modular-cli/tui-components` and `@agentclientprotocol/sdk`, and is published with the other examples.
- The Devin addon depends on `@modular-cli/acp-kit` instead of `@modular-cli/agent-client`.
- Add `ScrollView` to `@modular-cli/tui-components`: a generic, bottom-anchored scroll area with `pgup`/`pgdown` and a "new content below" line, extracted from the transcript viewport. The chat view uses it.
- Boundary checks: drop the `agent-client` package kind; add `acp-kit` as an example library allowed `sdk` and `tui-components`; keep the `child_process` ban for it (it is addon code).
- Tooling and docs: dev link package list, dev publish task, API reference generator, docs pages (`agentes-acp` becomes a guide on writing an ACP addon with the kit), the Devin README, the addon skill, GLOSSARY and a new ADR 0024 superseding the package decision of ADR 0023.

Non-goals: changing any chat behavior, the process port, the spawn permission or the full-screen flag; the Host frame (change `add-host-frame`); making `acp-kit` a stable contract.

Risk level: **rules** — package boundaries, distribution of an example package and an unreleased public package removal. No runtime behavior changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-client`: the ACP client is an example library outside the public API (new REQ-AGENT-15); behavior requirements are unchanged.
- `tui-components`: new `ScrollView` (REQ-TUI-17/18).
- `quality-gates`: REQ-GATE-06 allowed sets and REQ-GATE-21 scope name `acp-kit` instead of `agent-client`.
- `devin-addon`: REQ-DEVIN-01 dependencies name `@modular-cli/acp-kit`.

## Impact

- `app/api`: delete `packages/agent-client`; `tui-components` gains `ScrollView` (additive, surface snapshots change); boundaries config, scripts and gate tests; `test/manifests.gate.test.ts`; ADR 0001 package list.
- `app/addons-examples`: new `packages/acp-kit` (code and tests moved from `agent-client`, imports unchanged except `TranscriptViewport` → `ScrollView`); devin `package.json`, imports, fake agent and contract tests; workspace `minimumReleaseAgeExclude`; boundaries.
- `app/core`: boundaries config, scripts and gate tests; the shared-instance hooks test fixture name.
- Root: `scripts/dev-link.ts` and its test, `Taskfile.yml` publish loop, `GLOSSARY.md`, `docs/ACP_WRAPPERS.md`, `docs/adr/0024-*.md` and README, `.agents/skills/modular-cli-addon` (SKILL.md, `references/ports.md`).
- `app/docs`: `apiPackages` and the reference generator lose `agent-client`; `examples/components/agent-wrapper.tsx`; `addons/agentes-acp.mdx` and `addons/devin.mdx`.
- GLOSSARY: "Agent client" now names the kit; ADR 0022 (process port) and the REQ-ADDON-10 full-screen flag are unchanged.
