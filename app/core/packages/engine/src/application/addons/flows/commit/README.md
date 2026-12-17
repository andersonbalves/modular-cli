# Fluxo de confirmação (commit) de transação de addon

Recebe a posse transferida de uma transação preparada (`prepared-handles.ts`), avalia
o consentimento do usuário, grava o journal atômico (`locks/addons.journal`), promove
a geração preparada e o ponteiro `addons/current`, atualiza estado, cache de manifestos
e exclusões de segredos de forma idempotente, remove o journal, executa `npm rebuild`
para addons oficiais com `installScripts` permitidos e coleta gerações antigas sem
lease em [`commit.flow.ts`](./commit.flow.ts).

- Diagrama: [commit.flow.mmd](./commit.flow.mmd)
- Registro de handles que transfere posse: [`prepared-handles.ts`](../../prepared-handles.ts)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-04` | `generations-fs.ts`, `journal-recovery.ts`, `commit.flow.ts` | [generations-fs.test.ts](../../../../adapters/outbound/filesystem/generations-fs.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
| `REQ-INST-06` | `commit.flow.ts` | [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts) |
| `REQ-INST-07` | `domain/install/decide-consent.ts`, `commit.flow.ts` | [decide-consent.test.ts](../../../../domain/install/decide-consent.test.ts), [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts) |
| `REQ-INST-08` | `journal-recovery.ts`, `commit.flow.ts` | [journal-recovery.test.ts](../../journal-recovery.test.ts) |
| `REQ-MOD-06` | `domain/install/prepared-handle.ts`, `prepared-handles.ts`, `abort-prepared.ts`, `commit.flow.ts` | [prepared-handle.test.ts](../../../../domain/install/prepared-handle.test.ts), [module-writes.int.test.ts](../../../admin-reads/module-writes.int.test.ts) |
