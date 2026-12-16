# Medições do modular-cli

Ferramentas de desenvolvimento; nada daqui é distribuído.

## Inicialização (REQ-PERF-01)

```sh
cd app/core
pnpm run build
node bench/startup.ts --out bench/results/startup-<data>.json   # 20 amostras por condição, cerca de 8 min
node bench/startup.ts --samples 1 --addons 0,20 --out /tmp/x.json   # ensaio rápido
```

A matriz cruza `--version`, `--help`, `config show --json` e o primeiro render de `config show --simulate-tui` com 0, 20, 100 e 500 addons instalados, em quatro estados do cache de manifestos: `cold` (ausente), `warm`, `corrupt` (truncado) e `stale` (uma entrada desatualizada; não se aplica a 0 addons). Os comandos são internos para que o trabalho além da descoberta seja igual em todos os tamanhos. Cada home é temporário.

- **Tempo** — amostras sem instrumentação, intercaladas em rodadas. Na TUI o relógio para no primeiro render.
- **RSS** — `/usr/bin/time`; onde não existir, o relatório traz `unsupported: ["rss"]`.
- **Imports e sistema de arquivos** — uma execução instrumentada à parte por condição (`probes`).
- **Ambiente** — revisão, plataforma, CPU, memória e versões vão em `environment`.

O comando sai com código diferente de zero se uma amostra falhar ou se uma execução a quente carregar addon ou Ink (`violations`).

### Baseline de 2026-12-16

Medianas em ms (WSL2, 4 vCPUs, Node.js 26.15.0; outros contêineres ativos na máquina). Dados brutos em [`results/startup-2026-12-16.json`](results/startup-2026-12-16.json).

| `--help` | 0 | 20 | 100 | 500 |
| --- | --- | --- | --- | --- |
| warm | 141 | 145 | 158 | 177 |
| cold | 148 | 171 | 197 | 368 |
| corrupt | 152 | 152 | 195 | 355 |
| stale | — | 152 | 160 | 185 |

O primeiro render da TUI fica entre 478 e 537 ms em todas as condições a quente, e chega a cerca de 700 ms no `cold` com 500 addons.

### Imports frente a REQ-CMD-10 e REQ-DISC-03/04

O gate existente (`packages/cli/test/module-load.gate.test.ts`, 20 addons, cache quente) passa (4/4). A sonda registrou, para `--help`:

| Cache | Pacotes de addon importados |
| --- | --- |
| warm | 0 |
| stale | 1 (somente o pacote desatualizado) |
| cold ou corrupt | todos os instalados (20, 100 ou 500) |

Os três últimos estados seguem REQ-DISC-03/04, mas REQ-CMD-10 está escrito sem condição ("`--help` SHALL NOT import code from installed addons"). A diferença fica registrada para revisão separada; nenhum contrato nem o boot foram alterados.

## Executores de aceitação (REQ-PERF-02, REQ-RUN-02)

Precisa da CLI construída, de `task registry:up` e de `task otel:up`. O fluxo está em [`flow.mmd`](flow.mmd).

```sh
cd app/core
pnpm run build
node bench/suite.ts parity --workers 4                                   # veredito, sem medir
node bench/suite.ts pairs --pairs 20 --workers 1,4 --clean --out bench/results/suite-<data>.json
```

- **Paridade** — os mesmos casos, uma vez cada, todos aprovados, com os mesmos passos e as mesmas saídas de processo. Falta, duplicata, passo indefinido ou ambíguo e divergência saem com código diferente de zero, com o caso e o passo.
- **Pares** — a cada rodada um executor começa, alternadamente, para cada número de workers. Um par com condições diferentes, serviço fora do ar, execução incompleta ou falha de paridade fica em `invalid`, com a causa, e fora das distribuições.
- **Tempos** — `wallMs` é o comando inteiro visto de fora. `phases` separa a preparação (publicação e instalação das fixtures) e o encerramento. `--clean` apaga `dist/` e `target/` e registra os dois builds em `cleanCi`.
- **p95** — só aparece com pelo menos 20 amostras por executor e número de workers.
- **RSS** — pico da árvore de processos amostrado em `/proc` a cada 100 ms; ausente onde não há `/proc`.
- O relatório não aponta vencedor.

A baseline do Cucumber antes da reorganização dos steps está em [`results/cucumber-baseline-2026-12-16.json`](results/cucumber-baseline-2026-12-16.json): 106 casos em 303 s, 7,3 s de preparação e 3,6 s de limpeza.
