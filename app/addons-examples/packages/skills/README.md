# @modular-cli/addon-skills

Addon de exemplo construído apenas sobre o `@modular-cli/sdk` e `@modular-cli/tui-components`, demonstrando o padrão Flow-First FCIS com comandos headless e TUI.

## Comandos

- `list skill [--interactive]` — lista as skills disponíveis em tabela, `--json` ou TUI.
- `install skill <name>` — instala uma skill pelo nome.

## Desenvolvimento

```bash
pnpm run check
task examples:publish-dev
```
