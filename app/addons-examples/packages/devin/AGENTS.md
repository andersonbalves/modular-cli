# @modular-cli/addon-devin (agent guide)

Example addon built exclusively on `@modular-cli/sdk` demonstrating `auth: true` permission and `baseUrl` addon configuration.

- **Layout:** `src/domain/sessions.ts` (pure URL normalization & response decoding), `src/adapters/inbound/devin.handlers.ts` (`devin sessions list` via `context.auth.fetch`), `src/index.ts` (manifest).
- Tests cover both `AUTH/NO_SESSION` (`session: null`) and stubbed HTTP success/error responses via `@modular-cli/sdk/testing`.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
