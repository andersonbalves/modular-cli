# Replay sintético da instalação

Ferramenta de desenvolvimento, não publicada: repete a instalação piloto
(`application/addons/flows/install`) com entradas sintéticas e portas em memória,
e compara decisões, efeitos pedidos em ordem e resultado final.

```sh
cd app/core
pnpm run build
node experimental/replay/run.ts experimental/replay/fixtures/install-success.json
pnpm --filter modular-cli-experimental run acceptance
```

A saída é um JSON em stdout: `match` (código 0), `divergence` com `index` e `path`,
ou `invalid` com `path` e `reason` (código 1). Nenhum valor do fixture é ecoado.

## Formato do fixture, versão 1

| Campo | Conteúdo |
| :--- | :--- |
| `version` | `1` |
| `request` | `spec` e, opcionalmente, `registry`, `trust`, `grantEnv` (nomes de variáveis) |
| `clock` | um instante ISO por leitura do relógio, em ordem |
| `ids` | um número de geração por staging |
| `effects` | lista ordenada de `{ effect, input, response }` |
| `result` | `{ "ok": view }` ou `{ "error": { "category", "code" } }` |

Os efeitos aceitos e o formato de cada `input` e `response` estão em
[`fixture.ts`](./fixture.ts). Falhas tipadas usam `response.error`.

São recusados: outra versão, campo extra, efeito desconhecido, resposta ausente,
`env` que não seja lista de nomes, chaves como `token` ou `password` e textos com
cara de credencial (Bearer, `_authToken`, chave privada, senha em URL).

A detecção de credenciais é por padrão e não garante que um segredo de formato
desconhecido seja reconhecido: escreva fixtures só com dados inventados. Nada é
gravado a partir de execuções reais.

## Limitações

- Só a instalação é coberta; atualização, remoção e rollback não.
- A política é a sintética de [`synthetic-policy.ts`](./synthetic-policy.ts).

## Remoção

Apague `experimental/replay/`, `experimental/features/replay-sintetico.feature` e
`experimental/steps/replay.ts`.

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-REPLAY-01` | `replay.ts`, `compare.ts`, `sequence.ts` | [replay.test.ts](./replay.test.ts), [compare.test.ts](./compare.test.ts), [replay-sintetico.feature](../features/replay-sintetico.feature) |
| `REQ-REPLAY-02` | `fixture.ts` | [fixture.test.ts](./fixture.test.ts), [replay.test.ts](./replay.test.ts), [replay-sintetico.feature](../features/replay-sintetico.feature) |

Fluxo: [flow.mmd](./flow.mmd).
