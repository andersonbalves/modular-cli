# @modular-cli/acp-kit (agent guide)

Example library, not part of the public API (ADR 0024): a client for Agent Client Protocol (ACP) agents and its chat view, used by the `devin` addon. Addons declare it as an ordinary dependency. Layout: `domain/` (pure transcript, phases, mentions, telemetry), `application/` (the session flow), `adapters/outbound/` (the ACP connection over the SDK's process port) and `tui/` (the chat view). `sdk`, `tui-components`, `react` and `ink` are peer dependencies, provided by the Host.

**Allowed dependencies:** `@modular-cli/sdk` and `@modular-cli/tui-components`, never `ui-core`. It never imports `node:child_process`: processes come only from the process port (REQ-PORT-11). Enforced by `pnpm run boundaries`.

## Commands (from the project root)

```sh
pnpm --filter @modular-cli/acp-kit run build
pnpm exec vitest run --project @modular-cli/acp-kit
```

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015). Flows have a distinct name (`agent-session.flow.ts`, `agent-session.flow.mmd`; ADR 0011).
