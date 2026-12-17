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

## Fluxo e rastreabilidade

Diagrama de fluxo: [src/application/addon-manager.flow.mmd](./src/application/addon-manager.flow.mmd).

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-01` | `src/domain/install-spec.ts` | `src/domain/install-spec.test.ts` |
| `REQ-INST-07..11` | `src/application/addon-manager.flows.ts`, `src/tui/{consent,install-progress}/` | `src/adapters/inbound/addon-manager.handlers.test.ts`, `ConsentView.test.tsx`, `InstallProgressView.test.tsx` |
| `REQ-ADM-01..03` | `src/domain/list-view.ts`, `src/application/addon-manager.flows.ts` | `src/adapters/inbound/addon-manager.handlers.test.ts` |
| `REQ-SCAF-01..03` | `src/domain/scaffold/plan-scaffold.ts`, `src/tui/init-addon/` | `plan-scaffold.test.ts`, `InitAddonWizard.test.tsx` |
