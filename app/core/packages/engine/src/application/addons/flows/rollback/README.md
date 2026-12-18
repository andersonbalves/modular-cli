# Fluxo de rollback de addons

Restaura `addons/current` para a geração anterior disponível, reaplica o snapshot
`state-before.json` e reconstrói as entradas do cache de manifestos via commit com
journal em [`rollback.flow.ts`](./rollback.flow.ts).

- Diagrama: [rollback.flow.mmd](./rollback.flow.mmd)
- Orquestração que aciona o fluxo: [`addon-admin.ts`](../../addon-admin.ts)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-11` | `rollback.flow.ts` | [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-08` | `journal-recovery.ts`, `rollback.flow.ts` | [journal-recovery.test.ts](../../journal-recovery.test.ts), [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `rollback.flow.ts` | [lock-file.test.ts](../../../../adapters/outbound/filesystem/lock-file.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
