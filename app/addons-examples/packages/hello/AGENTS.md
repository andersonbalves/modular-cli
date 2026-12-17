# @modular-cli/addon-hello (agent guide)

Minimal example addon built only on `@modular-cli/sdk` and `@modular-cli/tui-components`.

- **Layout:** `src/domain/greeting.ts` (pure name rule), `src/adapters/inbound/hello.handlers.ts` (lazy-loaded headless handlers), `src/tui/AskView.tsx` with its pure state in `ask-view.state.ts`, `src/index.ts` (manifest with `hello say` and `hello ask`).
- Requirements and flow are in `README.md`.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
