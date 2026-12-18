# Fluxo de atualização de addons

Prepara uma atualização atômica em geração temporária para um ou todos os addons
instalados via registry em [`addon-update.flow.ts`](./addon-update.flow.ts). Retorna
`ok(null)` quando todos os candidatos já estão na maior versão compatível; caso
qualquer etapa falhe antes do commit, o estágio é descartado e o lock é liberado.

- Diagrama: [addon-update.flow.mmd](./addon-update.flow.mmd)
- Confirmação da transação preparada: [`flows/commit/commit.flow.ts`](../commit/commit.flow.ts)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-09` | `addon-update.flow.ts` | [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-03` | `domain/install/pick-version.ts`, `addon-update.flow.ts` | [pick-version.test.ts](../../../../domain/install/pick-version.test.ts), [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `addon-update.flow.ts` | [lock-file.test.ts](../../../../adapters/outbound/filesystem/lock-file.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
