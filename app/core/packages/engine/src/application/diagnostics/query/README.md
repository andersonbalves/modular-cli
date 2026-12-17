# Consultas somente leitura do host

`self doctor`, `self commands` e `self describe <caminho...>`. [`diagnostics-query.flow.ts`](./diagnostics-query.flow.ts) lê um
retrato limitado da CLI home com as leituras de `CliHomePort` e entrega às projeções puras
[`health.ts`](../../../domain/diagnostics/health.ts) e
[`catalog.ts`](../../../domain/diagnostics/catalog.ts). Não passa pelo boot: nada é criado,
recuperado, reconstruído, importado nem enviado pela rede. O cli chama este fluxo antes do boot;
o módulo `self` chega a ele por `context.queries`.

- Diagrama: [diagnostics-query.flow.mmd](./diagnostics-query.flow.mmd)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-DIAG-01` | `diagnostics-query.flow.ts`, `domain/diagnostics/health.ts` | [diagnostics-query.flow.test.ts](./diagnostics-query.flow.test.ts), [health.test.ts](../../../domain/diagnostics/health.test.ts) |
| `REQ-DIAG-02` | `diagnostics-query.flow.ts`, `domain/diagnostics/catalog.ts` | [diagnostics-query.flow.test.ts](./diagnostics-query.flow.test.ts), [catalog.test.ts](../../../domain/diagnostics/catalog.test.ts) |
