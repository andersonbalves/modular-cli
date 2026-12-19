# Fluxo de processos de um addon

Entrega ao addon a porta `process` de uma execução: autoriza o nome do executável contra a lista concedida, localiza o arquivo, inicia o processo sem shell, registra um span com o executável e o número de argumentos (nunca os argumentos) e mantém um registro para encerrar tudo quando o comando termina, em [`spawn-process.flow.ts`](./spawn-process.flow.ts).

- Diagrama: [spawn-process.flow.mmd](./spawn-process.flow.mmd)
- Entrada que usa este fluxo: [`run-command.flow.ts`](../../run-command/run-command.flow.ts), que chama `closeAll()` antes de devolver o resultado.
- Limite conhecido: o nome não é um hash. Um `devin` falso antes no `PATH` seria iniciado; é a mesma confiança que a pessoa já dá ao `PATH` (design D2 da change).

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-PORT-11` | `domain/permissions/authorize-spawn.ts`, `adapters/outbound/process/`, `spawn-process.flow.ts` | [authorize-spawn.test.ts](../../../domain/permissions/authorize-spawn.test.ts), [spawn-process.flow.test.ts](./spawn-process.flow.test.ts), [spawn-process.flow.int.test.ts](./spawn-process.flow.int.test.ts) |
| `REQ-PORT-12` | `adapters/outbound/process/node-process.ts`, `spawn-process.flow.ts` | [spawn-process.flow.int.test.ts](./spawn-process.flow.int.test.ts) |
