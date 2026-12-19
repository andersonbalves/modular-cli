# Fluxo de captura dos exemplos de terminal

Entrada única de `verify`, `capture`, `prepare` e `build` do projeto de documentação.
[`capture-examples.flow.ts`](./capture-examples.flow.ts) copia as fontes de trabalho ou
arquiva a revisão pedida num workspace temporário, recusa gravações versionadas e um
verificador diferente da revisão, lê todos os arquivos de
[`scenarios/`](../../../../../scenarios/) e decodifica cada cenário com o núcleo puro
[`scenario.ts`](../../../../domain/documentation/capture/scenario.ts), que só aceita os
comandos de uma tabela fixa, e só então compila api, core e os addons de exemplo
(Hello e Showcase) em isolamento. Cada cenário roda com HOME, CLI home e configuração npm
temporários; nenhuma gravação anterior satisfaz a verificação.

- Diagrama: [flow.mmd](./flow.mmd)
- Ponto de entrada do processo: [`bootstrap/capture.ts`](../../../../bootstrap/capture.ts)
- Efeitos: [`capture/prepare.ts`](../../../../adapters/outbound/capture/prepare.ts) (workspace,
  processos e cache de dependências), [`capture/observe.ts`](../../../../adapters/outbound/capture/observe.ts)
  (streams, PTY e asciicast) e [`reference/`](../../../../adapters/outbound/reference/) (referência,
  conteúdo revisado e checagem de links)
- Pre-push: `scripts/prek-wrapper.mjs` resolve as pontas enviadas e
  `scripts/verify-docs-push.mjs` chama `verify --revision` para cada uma; a reprodução manual é
  `task docs:verify -- --revision <commit>`.

Falhas e interrupções seguem o mesmo caminho de limpeza: nada é promovido sem uma execução
completa, cada invocação usa staging próprio e a saída anterior permanece em caso de falha.

## Rastreabilidade

`REQ-DOC-01`, `REQ-DOC-02`, `REQ-DOC-04` e `REQ-GATE-20` são verificados pela exportação, pela
revisão manual das interações e pelos casos de push registrados na change `add-documentation-site`;
a documentação não exige BDD nem E2E.

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-DEV-14` | `capture-examples.flow.ts`, `scenario.ts` | [scenario.test.ts](../../../../domain/documentation/capture/scenario.test.ts) |
| `REQ-DOC-10` | `scenario.ts`, `observe.ts`, `scenarios/*.yaml` | [scenario.test.ts](../../../../domain/documentation/capture/scenario.test.ts), [observe.int.test.ts](../../../../adapters/outbound/capture/observe.int.test.ts) |
| `REQ-DOC-03` | `map-reference.ts`, `generate-reference.ts` | [map-reference.test.ts](../../../../domain/documentation/reference/map-reference.test.ts) |
| `REQ-DOC-05` | `validation.ts`, `observe.ts`, `terminal.tsx` | [scenario.test.ts](../../../../domain/documentation/capture/scenario.test.ts), [terminal.test.ts](../../../../components/terminal/terminal.test.ts) |
| `REQ-GIF-05`, `REQ-GUIDE-01` | `media-check.ts`, `publish-media.ts` | [media-check.test.ts](../../../../domain/documentation/gifs/media-check.test.ts), [publish-media.int.test.ts](../../../../adapters/outbound/reference/publish-media.int.test.ts) |
| `REQ-GUIDE-02` | `check-examples.ts`, `examples.ts`, `examples/` | [examples.test.ts](../../../../domain/documentation/reference/examples.test.ts), [example-code.test.tsx](../../../../components/reference/example-code.test.tsx) |
| `REQ-GATE-20` | `scripts/prek-wrapper.mjs`, `scripts/verify-docs-push.mjs` | verificação manual |
