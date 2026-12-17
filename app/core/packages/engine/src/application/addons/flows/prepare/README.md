# Fluxo de preparação de instalação de addon

Valida a especificação de instalação, aplica os gates de política antes e depois do
staging, adquire o lock `addons` (recuperando eventual journal pendente), resolve a
maior versão compatível com o SDK do host, prepara uma geração temporária com
`--ignore-scripts` e inspeciona o manifesto em processo filho, retornando uma
transação preparada com o preview de permissões em [`prepare.flow.ts`](./prepare.flow.ts).

- Diagrama: [prepare.flow.mmd](./prepare.flow.mmd)
- Entrada que orquestra este fluxo: [`flows/install/install.flow.ts`](../install/install.flow.ts)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-02` | `prepare.flow.ts` | [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts) |
| `REQ-INST-03` | `domain/install/pick-version.ts`, `prepare.flow.ts` | [pick-version.test.ts](../../../../domain/install/pick-version.test.ts), [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts) |
| `REQ-INST-04` | `generations-fs.ts`, `journal-recovery.ts`, `prepare.flow.ts` | [generations-fs.test.ts](../../../../adapters/outbound/filesystem/generations-fs.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `prepare.flow.ts` | [lock-file.test.ts](../../../../adapters/outbound/filesystem/lock-file.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
| `REQ-INST-13/14` | `adapters/outbound/registry/npm-client.ts`, `prepare.flow.ts` | [npm-client.test.ts](../../../../adapters/outbound/registry/npm-client.test.ts) |
