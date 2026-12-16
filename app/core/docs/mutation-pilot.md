# Piloto de mutação no domínio

Evidência de `REQ-GATE-16`. A mutação mede se os testes percebem uma regra alterada; é um número separado da cobertura de linhas e **não há meta nem limite** para ele.

## Como reproduzir

```bash
task core:mutation -- --target packages/engine/src/domain/install/decide-consent.ts \
  --test packages/engine/src/domain/install/decide-consent.test.ts
task core:mutation -- --target packages/engine/src/domain/install/pick-version.ts \
  --test packages/engine/src/domain/install/pick-version.test.ts
```

`scripts/mutation.ts` copia `packages/` para um diretório temporário, roda os testes sem mutação (se falharem, a execução fica incompleta) e depois um mutante por vez. Operadores: comparação, lógicos, remoção de `!`, literais booleanos, condição fixa em `true`/`false` e `every`↔`some`. Uma execução que quebra termina com status 1, sem contagens.

## Resultado medido (2026-12-16, vitest 5.1.2, Node 26.15.0, linux-x64)

| Alvo | Mortos | Sobreviventes | Não cobertos | Timeout | Custo |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `decide-consent.ts` | 16 | 1 | 0 | 0 | 8,9 s |
| `pick-version.ts` | 32 | 14 | 3 | 0 | 23,5 s |

## Decisões sobre os sobreviventes

| Local | Mutação | Regra afetada | Decisão |
| :--- | :--- | :--- | :--- |
| `decide-consent.ts:29` | condição → `true` | A mensagem de consentimento só cita `auth` quando declarado (`REQ-INST-07`). | **Lacuna**: o teste confere a presença, não a ausência. |
| `pick-version.ts:17-19` (4) | condição → `false`, `\|\|` → `&&` | Itens malformados do `npm view` são descartados (`REQ-INST-03`). | **Lacuna**: falta um caso com item nulo ou sem `version`. |
| `pick-version.ts:24` (3) | condição → `false`, `\|\|` → `&&` | `peerDependencies` que não é objeto é ignorado (`REQ-INST-03`). | **Lacuna**: falta um caso com `null` ou lista. |
| `pick-version.ts:76` (3) | condição e `===` | A mensagem cita o pacote quando ele é conhecido. | **Lacuna**: nenhum teste lê a mensagem. |
| `pick-version.ts:23` | condição → `true` | Leitura de `peerDependencies` ausente. | Equivalente: propriedade ausente já é `undefined`. |
| `pick-version.ts:30` | condição → `true` | Omissão do peer ausente. | Equivalente: `undefined` também é incompatível e descrito como “não declarado”. |
| `pick-version.ts:49` e `:64` (2) | `&&` → `\|\|` | Guarda de tipo sobre itens já normalizados. | Equivalente: os itens são sempre objetos. |

Os três mutantes não cobertos estão em `npmViewSelector` (`pick-version.ts:38`), que a suíte do alvo não chama.

## Antes de definir um orçamento

As lacunas ficam registradas para revisão; fechá-las e escolher um limite são decisões posteriores ao piloto. O custo observado (cerca de 0,5 s por mutante) permite rodar sob demanda, mas não em hook de commit ou push.
