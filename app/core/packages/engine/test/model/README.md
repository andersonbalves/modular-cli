# Propriedades e modelo de operações preparadas

Evidência de `REQ-GATE-15`. O modelo (`prepared-model.ts`) é independente da implementação e é comparado, depois de cada ação gerada, com o gerenciador real (`prepared-system.ts`) sobre um CLI home temporário.

## Invariantes

| ID | Regra | Requisitos |
| :--- | :--- | :--- |
| `INV-CONSENT-CEILING` | A concessão a um addon da comunidade está contida no declarado, no teto e no que o usuário concedeu. | `REQ-INST-07` |
| `INV-LOCK` | O lock `addons` está preso exatamente enquanto há um handle aberto. | `REQ-INST-12`, `REQ-MOD-06` |
| `INV-STAGING` | Existe um diretório de staging por handle aberto, e nenhum além disso. | `REQ-MOD-06` |
| `INV-COMMIT` | Só um commit bem-sucedido muda a geração ativa. | `REQ-INST-07`, `REQ-MOD-05` |
| `INV-HANDLE` | Cada operação devolve o código exigido pelas regras de posse e uso único. | `REQ-MOD-05`, `REQ-MOD-06` |

As ações cobrem preparar (com falha do npm ou de carregamento), confirmar (com recusa de consentimento ou falha de carregamento), abortar, disputar o mesmo handle (commit contra commit e commit contra abort) e limpar os handles de um comando.

## Executar

Na raiz de `app/core`:

```bash
pnpm exec vitest run packages/engine/test/model
MODEL_RUNS=1000 pnpm exec vitest run packages/engine/test/model/conformance
```

## Reproduzir uma falha

O `fast-check` imprime `seed`, `path` (caminho de redução) e o contraexemplo, que termina em `replayPath="…"`. Com a mesma versão do `fast-check` (registrada em `replay-records.json`):

```bash
MODEL_SEED=<seed> MODEL_PATH=<path> MODEL_REPLAY_PATH=<replayPath> \
  pnpm exec vitest run packages/engine/test/model/conformance
```

`replay.pbt.test.ts` faz isso automaticamente com duas falhas plantadas (`faulty.ts`) e os parâmetros de `replay-records.json`.
