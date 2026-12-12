# @modular-cli/addon-manager

Módulo embutido da `modular-cli` responsável por instalar, atualizar, remover, restaurar, administrar e criar addons.

## Comandos

- `addon install <spec>` — instala um addon do registry ou `.tgz` em transação por gerações (suporta `--registry`, `--trust`, `--grant-env` e tela de consentimento TUI).
- `addon update [package]` — atualiza um ou todos os addons de registry em uma única transação atômica.
- `addon uninstall <package>` — remove pacote, estado, cache e segredos preservando `config.yaml`.
- `addon rollback` — restaura a geração anterior e o snapshot `state-before.json`.
- `addon list` — lista módulos, built-ins e addons instalados (incluindo entradas inválidas).
- `addon enable <package>` / `addon disable <package>` — habilita ou desabilita um addon (módulos não podem ser desabilitados).
- `addon permissions <package>` — consulta ou altera concessões (`--grant-env`, `--revoke-env`).
- `init addon [directory]` — gera um novo projeto de addon no padrão FCIS.
