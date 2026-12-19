# @modular-cli/addon-devin (agent guide)

Thin ACP wrapper: `devin [prompt...]` starts `devin acp` through `context.process` and renders the chat with `AgentChatView` from `@modular-cli/agent-client` (ADR 0023). The only permission is `spawn: ["devin"]`; there is no HTTP and no `auth`.

- **Layout:** `src/index.ts` (manifest: one view-only command, `binaryPath` setting), `src/domain/chat-plan.ts` (options → start args, how the session opens, first prompt), `src/domain/devin-hints.ts` (Devin's install hint on `EXECUTABLE_NOT_FOUND`), `src/tui/DevinView.tsx` (the view and the Devin extension object).
- **Never** import `node:child_process` in `src/` (REQ-GATE-21, `pnpm run boundaries`). `scripts/smoke.ts` is outside `src/` and talks to the real Devin only through `task devin:smoke`.
- **Tests:** `test/fake-agent.ts` is a scripted ACP agent on the testing kit's process (`createTestContext({ process })`). `src/devin-traffic.contract.test.ts` replays `fixtures/traffic/*.jsonl` through `reduceTranscript`; a new ignored update kind or a non-message line must be listed there on purpose.
- **Fixtures:** recorded with `strace` and cleaned with `scripts/extract-traffic.py` (`--rescrub <file>` reapplies the cleaning). Before committing a new capture, grep it for the account name, home paths, hook output and local skill names.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
