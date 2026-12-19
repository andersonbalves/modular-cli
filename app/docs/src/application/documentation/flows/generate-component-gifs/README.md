# Fluxo de geração dos GIFs dos componentes

Entrada de `task docs:gifs`. [`generate-component-gifs.flow.ts`](./generate-component-gifs.flow.ts)
confere que o `agg` está instalado, copia as fontes de trabalho para um workspace temporário (o
mesmo isolamento da [captura de exemplos](../capture-examples/README.md)), compila a CLI e o
Showcase e lê o catálogo de `showcase catalog --json`. O núcleo puro
[`gif-scenarios.ts`](../../../../domain/documentation/gifs/gif-scenarios.ts) deriva uma gravação
por componente do catálogo, mais a visão geral da galeria; cada uma roda num PTY, vira cast e
vira GIF por [`agg`](../../../../adapters/outbound/gifs/agg.ts). Só depois de todas as conversões
e da checagem de tamanho uniforme e paisagem
([`gif-size.ts`](../../../../domain/documentation/gifs/gif-size.ts)) o diretório
`docs/media/` é substituído de uma vez; uma falha ou SIGINT (saída 130) mantém os GIFs anteriores.

- Diagrama: [generate-component-gifs.flow.mmd](./generate-component-gifs.flow.mmd)
- Ponto de entrada do processo: [`bootstrap/gifs.ts`](../../../../bootstrap/gifs.ts)
- Decisão: [ADR 0021](../../../../../../../docs/adr/0021-versioned-component-gifs.md)

## Rastreabilidade

| Requisito | Prova |
| :--- | :--- |
| `REQ-GIF-01` um GIF por componente do catálogo | [`gif-scenarios.test.ts`](../../../../domain/documentation/gifs/gif-scenarios.test.ts), [`gif-scenarios.pbt.test.ts`](../../../../domain/documentation/gifs/gif-scenarios.pbt.test.ts) |
| `REQ-GIF-03` tamanho paisagem uniforme | [`gif-size.test.ts`](../../../../domain/documentation/gifs/gif-size.test.ts) |
| `REQ-GIF-04` `agg` opcional, parada clara | [`agg.test.ts`](../../../../adapters/outbound/gifs/agg.test.ts) |
| `REQ-GIF-05` promoção atômica e SIGINT | [`outputs.int.test.ts`](../../../../adapters/outbound/capture/outputs.int.test.ts) |
