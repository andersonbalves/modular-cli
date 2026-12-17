# @modular-cli/engine

Implementação da plataforma, em FCIS: política e confiança, CLI home, descoberta de addons com cache de manifestos, fluxo de execução de um comando (com rede de segurança e cancelamento) e o _recorder_ de telemetria em memória.

**Dependências permitidas:** `@modular-cli/sdk`, `@modular-cli/module-api` (verificado por `pnpm run boundaries`).

## Uso

O `cli` monta o motor com `createEngine(deps)` e chama dois fluxos:

- `engine.boot(input)`: estágio 1. Lê política, `config.yaml`, `state/` e o addon home, reconcilia, atualiza o cache e devolve a árvore de comandos e os avisos.
- `engine.runCommand(input)`: estágio 2. Importa só a fonte escolhida, monta o contexto e devolve o resultado normalizado com o código de saída. Nunca lança.

Cada fluxo tem `<nome>.flow.mmd` e `README.md` ao lado do código, com a rastreabilidade dos requisitos (`src/application/boot`, `src/application/run-command`, `src/application/addons/flows/`).

## Comandos

A partir da raiz do projeto (`app/core`):

```sh
pnpm --filter @modular-cli/engine run build
pnpm exec vitest run packages/engine
```
