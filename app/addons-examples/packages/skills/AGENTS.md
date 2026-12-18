# @modular-cli/addon-skills (agent guide)

Example addon built exclusively on `@modular-cli/sdk` and `@modular-cli/tui-components` (never imports `module-api` or `engine`).

- **Layout:** `src/domain/skills.ts` (pure catalog), `src/adapters/inbound/skills.handlers.ts` (lazy-loaded headless handlers), `src/tui/SkillsView.tsx` (Ink view), `src/index.ts` (manifest with `list skill` and `install skill`).
- Tested with `@modular-cli/sdk/testing` (`createTestContext`, `runCommand`) and `ink-testing-library`.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
