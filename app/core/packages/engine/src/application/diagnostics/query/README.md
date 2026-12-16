# Consultas somente leitura do host

`self doctor`, `self commands` e `self describe <caminho...>`. [`flow.ts`](./flow.ts) lê um
retrato limitado da CLI home com as leituras de `CliHomePort` e entrega às projeções puras
[`health.ts`](../../../domain/diagnostics/health.ts) e
[`catalog.ts`](../../../domain/diagnostics/catalog.ts). Não passa pelo boot: nada é criado,
recuperado, reconstruído, importado nem enviado pela rede. O cli chama este fluxo antes do boot;
o módulo `self` chega a ele por `context.queries`.

- Diagrama: [flow.mmd](./flow.mmd)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-DIAG-01` | `flow.ts`, `domain/diagnostics/health.ts` | [flow.test.ts](./flow.test.ts), [health.test.ts](../../../domain/diagnostics/health.test.ts) |
| `REQ-DIAG-02` | `flow.ts`, `domain/diagnostics/catalog.ts` | [flow.test.ts](./flow.test.ts), [catalog.test.ts](../../../domain/diagnostics/catalog.test.ts) |
