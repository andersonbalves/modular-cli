# @modular-cli/config-manager

Módulo embutido da `modular-cli` para consultar, editar e redefinir a configuração da CLI e dos addons.

## Comandos

- `config show` — exibe as configurações efetivas da CLI, a origem de cada valor (`file` ou `default`) e o caminho de `config.yaml` (suporta `--interactive`).
- `config get <key>` — lê uma configuração efetiva da CLI.
- `config set <key> <value>` — altera apenas a chave informada em `config.yaml` preservando comentários e ordem; rejeita chaves de política.
- `config addon <id> [set <key> <value>]` — exibe campos declarados (segredos mascarados) ou grava valores comuns em `config.yaml` e segredos em `state/secrets.json` (modo `0600`).
- `config reset [--yes]` — move `config.yaml` para um backup com timestamp sem alterar `state/` nem `addons/`.

## Fluxo e rastreabilidade

Diagrama de fluxo: [src/application/flow.mmd](./src/application/flow.mmd).

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-CFG-01` | `src/application/flows.ts`, `src/tui/config/ConfigView.tsx` | `src/adapters/inbound/handlers.test.ts`, `ConfigView.test.tsx` |
| `REQ-CFG-02..04` | `src/application/flows.ts`, `src/adapters/inbound/handlers.ts` | `src/adapters/inbound/handlers.test.ts` |
| `REQ-CFG-05` | `src/application/flows.ts`, `src/tui/config/ConfigResetView.tsx` | `src/adapters/inbound/handlers.test.ts`, `ConfigView.test.tsx` |
