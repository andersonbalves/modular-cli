# @modular-cli/self-manager (agent guide)

Built-in privileged module implementing `self update|rollback|status|uninstall`.

- **Allowed dependencies:** `@modular-cli/sdk`, `@modular-cli/module-api`. Never imports `@modular-cli/engine`.
- **Layout:** `src/self-manager.handlers.ts` (headless handlers, one per command, mapping the `installation` port to output), `src/index.ts` (stage-1 manifest with lazy `loadHeadless`).
- All effects (npm, lock files, pointer switch, profile edits, removal) run in `@modular-cli/engine` behind `ModuleContext.installation`; the module only maps options to requests and results to PT-BR messages.
- Changing a command's options also changes `builtin-manifests.json` (generated at build time) and the acceptance features under `app/core/acceptance/features/`.
