# @modular-cli/config-manager (agent guide)

Built-in privileged module implementing `config show|get|set|addon|reset`.

- **Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`, `@modular-cli/tui-components`, `react`, `ink`. Never imports `@modular-cli/engine`.
- **Layout:** `src/application/` (flows over `ModuleContext.settings`), `src/adapters/inbound/` (lazy-loaded headless handlers), `src/tui/config/` (`ConfigView`), `src/index.ts` (stage-1 manifest).
- All YAML editing, locking and `state/secrets.json` writes live in `@modular-cli/engine` behind `SettingsAdminPort`.
