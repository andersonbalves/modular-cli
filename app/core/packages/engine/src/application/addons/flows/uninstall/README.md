# Fluxo de desinstalação de addon

Remove um addon instalado por meio de uma geração temporária, apagando suas entradas
de estado, cache de manifestos e segredos (preservando sua seção em `config.yaml`)
sob os locks `addons` e `secrets` em ordem total em
[`uninstall.flow.ts`](./uninstall.flow.ts).

- Diagrama: [uninstall.flow.mmd](./uninstall.flow.mmd)
- Orquestração que aciona o fluxo: [`addon-admin.ts`](../../addon-admin.ts)

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-10` | `uninstall.flow.ts` | [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-08` | `journal-recovery.ts`, `uninstall.flow.ts` | [journal-recovery.test.ts](../../journal-recovery.test.ts), [lifecycle-ops.int.test.ts](../../lifecycle-ops.int.test.ts) |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `uninstall.flow.ts` | [lock-file.test.ts](../../../../adapters/outbound/filesystem/lock-file.test.ts), [journal-recovery.test.ts](../../journal-recovery.test.ts) |
