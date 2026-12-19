# ADR 0024 — The API supplies capabilities; addons own protocols and layouts

- **Status** — accepted
- **Date** — 2026-12-19

## Context

ADR 0023 put the ACP client and its chat view in `@modular-cli/agent-client`, a package of the public API. The API then owned an agent's protocol, its conversation flow and its screen layout. Every new agent or layout need would become a change to the API: addon authors lose freedom, and the API team becomes a gatekeeper for product decisions it does not own.

## Decision

- **The public API (`sdk`, `tui-components`, `ui-core`) supplies capabilities and generic building blocks only.** Capabilities are what needs the Host: ports (`process`, `config`, `auth`...), permissions (`spawn`) and Host behavior such as full screen. Building blocks are protocol-free components (`Markdown`, `DiffView`, `PromptInput`, `Collapsible`, `ScrollView`).
- **Protocols, flows and layouts belong to addons.** The ACP client moves to `@modular-cli/acp-kit`, an example library in `app/addons-examples/packages/acp-kit`. It is published with the examples and is not a contract. An addon declares it as an ordinary dependency, installed with the addon; its `react`, `ink`, `sdk` and `tui-components` imports resolve to the Host's copies through the shared-instance hooks (REQ-DISC-09), which also guard a workspace-linked dependency by its package directory.
- **The transcript viewport becomes `ScrollView`** in `tui-components` (REQ-TUI-17/18): a generic bottom-anchored scroll area that any addon can use.
- **The Host keeps one reserved area: the frame** (REQ-TUI-19/20), a one-row header and a footer empty for now, around every view. Everything else on screen, key hints included, is the addon's.
- **A component joins the API when it is generic**: no protocol types, no product wording, useful to more than one kind of addon.

## Consequences

- An agent wrapper depends on `sdk`, `tui-components` and, if it wants, the kit; it can also copy and adapt the kit.
- The kit has no generated API reference and no compatibility promise; the ACP guide documents its main props.
- Boundary checks name `acp-kit` instead of `agent-client` (REQ-GATE-06/21).
- ADR 0023's package decision is superseded; its ACP design (pure transcript, decoding at the boundary, extensions, mentions, recorded traffic) stands and now describes the kit.

## Alternatives considered

- **Keep `agent-client` in the API** — every agent or layout need becomes an API change.
- **Put the client inside the Devin addon** — fewer packages, but a second ACP addon would copy it.
- **Keep the viewport in the kit** — every chat-like addon would rebuild it; Ink has no scroll area.
