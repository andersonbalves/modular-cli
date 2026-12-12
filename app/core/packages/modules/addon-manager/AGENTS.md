# @modular-cli/addon-manager (agent guide)

Built-in privileged module implementing `addon *` and `init addon` commands.

- **Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`, `@modular-cli/tui-components`, `react`, `ink`, `semver`, `validate-npm-package-name`. Never imports `@modular-cli/engine`.
- **Layout:** `src/domain/` (pure spec parsing, list formatting, scaffold planning), `src/application/` (flows over `ModuleContext`), `src/adapters/inbound/` (lazy-loaded headless handlers), `src/tui/` (`ConsentView`, `InstallProgressView`, `InitAddonWizard` with pure `*.state.ts` reducers), `src/index.ts` (stage-1 manifest).
- All filesystem, lock, npm and journal effects execute in `@modular-cli/engine` behind `ModuleContext.addons` and `ModuleContext.scaffold`.
