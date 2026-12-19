# ADR 0023 — Agent client and ACP wrappers

- **Status** — accepted; the package decision (the client in app/api) is superseded by [0024](0024-api-supplies-capabilities-addons-own-protocols.md): the client is now the example library `@modular-cli/acp-kit`
- **Date** — 2026-12-19

## Context

Coding agents such as Devin speak the Agent Client Protocol (ACP v1) over stdio. Wrapping one in the CLI's TUI needs the same pieces every time: the connection, a session lifecycle (new, load, continue, pick), a transcript with Markdown, tool calls, diffs and permission prompts, and fast redraws. Building them inside each addon would duplicate a large, protocol-shaped component.

## Decision

- **`@modular-cli/agent-client` (app/api) holds the generic ACP client.** It contains the connection over the process port (ADR 0022), the session controller, the pure transcript reducer and `AgentChatView`. It depends on `sdk`, `tui-components` and `@agentclientprotocol/sdk` (pinned to 1.9.0, the last release with `ClientSideConnection`). It is a regular dependency of the addon, not a Host-provided peer.
- **The transcript is a pure reducer** (`reduceTranscript`). Finished entries render once in Ink `<Static>`, and the live tail redraws at most 30 times a second. Updates that arrive before the session opens are held and delivered when it opens. A `user_message_chunk` that echoes the text the client just sent is consumed and not shown twice.
- **Full screen is the module's request, mounted by the Host.** A `TuiModule` with `fullScreen: true` is mounted on the terminal's alternate screen, which is restored when the view ends (REQ-ADDON-10). The view reads it with `useScreen()` (REQ-TUI-16). There, `AgentChatView` pins the prompt, status and key hints to the bottom and scrolls the transcript in a viewport with `pgup`/`pgdown`. It keeps the last 200 entries and holds the reader's place when output arrives while scrolled up (REQ-AGENT-14). Inline, finished entries still go to `<Static>`. The Devin addon asks for full screen.
- **Decoding happens at the boundary.** A malformed message becomes an ignored event (logged at debug with the method name only). All agent text is sanitized before rendering.
- **A wrapper adds only an extension object:** `onExtNotification`, `onExtRequest` and `mentions: { search, encode }`. Without it the client is plain ACP, and the connection answers unknown extension requests with method-not-found.
- **Mentions:** `@` completes with the wrapper's items. On submit, a label still whole in the text is sent as the wrapper encodes it: rewritten text, or a resource link. The Devin addon lists only names under the cwd with `node:fs` in its own outbound adapter, at most 5000 entries and without `.git` and `node_modules`, and sends `@<absolute path>`. The SDK has no file system permission, and REQ-PORT-01 constrains the context, not an addon's shell. This adds no permission.
- **Vendor behavior is pinned by recorded traffic.** Sanitized captures of Devin's own TUI (`packages/devin/fixtures/traffic`) are replayed in a contract test against the reducer, and `task devin:smoke` checks a real turn on demand.

## Consequences

- A new agent wrapper is a manifest, a view and, if needed, an extension object.
- Devin's extensions are undocumented and may change between releases. The README records the tested version (3000.17.20), and the contract test fails when a new update kind appears.
- Mid-turn prompts, `!` shell commands and Devin's status channel are deferred (issue #32).

## Alternatives considered

- **Everything inside the Devin addon** — every wrapper would copy the client.
- **A generic extension plugin API** — no second wrapper needs one yet.
- **An `fs` permission for the mention listing** — a new policy surface for a list of names.
- **Full screen through Ink's `<Static>` plus clearing the screen** — `<Static>` output cannot scroll back inside the view, and the scrollback would mix with the previous terminal content.
- **A host-wide full-screen flag** — every other view is short and belongs in the scrollback.
