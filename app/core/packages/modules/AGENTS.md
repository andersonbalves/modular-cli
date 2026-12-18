# modules (agent guide)

Holds one package per built-in module. A module depends only on `@modular-cli/module-api`, `@modular-cli/sdk` and `@modular-cli/tui-components`; never on `@modular-cli/engine`. This folder is not a package itself.

Tests: unit twin `<name>.test.ts(x)` beside each behavioral file; other suites use `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` (ADR 0015).
