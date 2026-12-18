# Roadmap do modular-cli

## Próxima entrega

As changes **01** a **07** estão arquivadas. Aplicar e arquivar uma change por vez.

| Ordem | Change | Depende de | Estado |
| --- | --- | --- | --- |
| 01 | [`harden-runtime-and-test-infrastructure`](../openspec/changes/archive/2026-12-16-harden-runtime-and-test-infrastructure/proposal.md) | — | **Arquivada** |
| 02 | [`benchmark-and-compare-acceptance-runners`](../openspec/changes/archive/2026-12-16-benchmark-and-compare-acceptance-runners/proposal.md) | 01 | **Arquivada** |
| 03 | [`standardize-fcis-architecture`](../openspec/changes/archive/2026-12-16-standardize-fcis-architecture/proposal.md) | 02 | **Arquivada** |
| 04 | [`strengthen-testing-and-traceability`](../openspec/changes/archive/2026-12-16-strengthen-testing-and-traceability/proposal.md) | 03 | **Arquivada** |
| 05 | [`addon-conformance-and-diagnostics`](../openspec/changes/archive/2026-12-16-addon-conformance-and-diagnostics/proposal.md) | 04 | **Arquivada** |
| 06 | [`flow-replay-and-mcp-exploration`](../openspec/changes/archive/2026-12-16-flow-replay-and-mcp-exploration/proposal.md) | 05 | **Arquivada** |
| 07 | [`add-visual-foundation`](../openspec/changes/archive/2026-12-18-add-visual-foundation/proposal.md) | 06 | **Arquivada** |
| 08 | [`add-showcase-addon`](../openspec/changes/add-showcase-addon/proposal.md) | 07 | **Em implementação** |
| 09 | [`add-watch-mode`](../openspec/changes/add-watch-mode/proposal.md) | 07 | **Em implementação** |

Em paralelo, [`add-documentation-site`](../openspec/changes/add-documentation-site/proposal.md) está **em implementação**: site estático em `app/docs` com exemplos de terminal capturados da CLI real ([ADR 0018](adr/0018-static-documentation-site.md), [ADR 0019](adr/0019-reproducible-terminal-capture.md)). Não altera contratos da CLI nem depende da 05 ou da 06.

Cada pasta contém a proposta, os deltas em `specs/`, o desenho técnico em `design.md` e a lista de execução em `tasks.md`. Ao iniciar, marque a change como **em implementação**. Ao arquivar, atualize o link para a pasta datada em [archive](../openspec/changes/archive/) e marque **arquivada**.

```mermaid
flowchart LR
  A["01 Confiabilidade"] --> B["02 Desempenho e E2E"]
  B --> C["03 Arquitetura"]
  C --> D["04 Testes"]
  D --> E["05 Conformidade e diagnóstico"]
  E --> F["06 Replay e MCP"]
  F --> G["07 Identidade visual"]
  G --> H["08 Showcase"]
  G --> I["09 Modo watch"]
```

## Onda 1 — Confiabilidade e desempenho

### 01 · Operações preparadas e infraestrutura de testes

- Garantir uso único, limpeza do staging e liberação do lock mesmo quando falha o carregamento do commit.
- Encerrar esperas e recolher todos os processos do cenário antes de remover diretórios.
- **Conclusão** — testar falhas com locks e processos reais e demonstrar que o typecheck detecta erros em testes e steps sem incluí-los na distribuição.

### 02 · Benchmarks e executores E2E

- Medir boot, preparação, execução e custo total em ambientes equivalentes. Registrar a referência TypeScript antes de otimizar.
- **Conclusão** — TypeScript e Rust executam a mesma suíte Gherkin completa, com relatório de paridade, tempos, memória, falhas e qualidade dos diagnósticos.
- **Decisão mantida em aberto** — os dois executores continuam disponíveis. A escolha futura cabe ao mantenedor, independentemente do resultado do benchmark.

## Onda 2 — Arquitetura e qualidade

### 03 · Organização FCIS

- Usar a instalação de addons como piloto. Separar leituras e escritas, agrupar adapters e transferir a composição para o bootstrap.
- **Conclusão** — fluxo, testes e diagrama localizáveis, fronteiras verificadas e carregamento sob demanda preservado na comparação com a 02.
- **Resultado** — piloto em `engine/src/application/addons/flows/install/`, provedores adiados criados no bootstrap e verificações `flow-navigation` e `composition-lazy-adapters` ([ADR 0011](adr/0011-flow-directories-and-lazy-composition.md)).

### 04 · Testes e rastreabilidade

- Classificar testes gêmeos e exceções, mapear requisitos e formalizar propriedades reproduzíveis.
- **Conclusão** — relatório revisado, regra incremental no piloto, modelo de operações preparadas e experimento de mutação com custo medido. Revisar antes de expandir aos três projetos.
- **Resultado** — [evidência e rastreabilidade](EVIDENCIA_DE_TESTES.md) com bloqueio apenas na instalação ([ADR 0012](adr/0012-test-evidence-and-incremental-enforcement.md)). Pendentes de decisão: expandir o bloqueio e fechar as lacunas apontadas pelo [piloto de mutação](../app/core/docs/mutation-pilot.md).

## Onda 3 — Evolução do produto

### 05 · Conformidade e diagnóstico

- Validar addons por uma API pública de testes. Oferecer `self doctor`, `self commands` e `self describe <path...>` em português e JSON sob a raiz já reservada `self`.
- **Conclusão** — consumidor externo e versão publicada compatível verificados, catálogo versionado e consultas sem exposição de segredos.
- **Resultado** — `verifyAddon` no kit de testes do SDK, matriz de artefatos publicados no `contract-smoke` e [consultas somente leitura](DIAGNOSTICO.md) ([ADR 0013](adr/0013-read-only-diagnostics-and-conformance-versioning.md)).

### 06 · Replay e MCP experimental

- Reproduzir uma instalação sintética em memória e avaliar consultas MCP selecionadas a partir do catálogo da 05.
- **Conclusão** — replay identifica divergências sem efeitos reais e o protótipo recusa operações fora do escopo, preservando permissões e consentimento do host.
- **Resultado** — [replay sintético](../app/core/experimental/replay/README.md) da instalação e [protótipo MCP](../app/core/experimental/mcp/README.md) com duas consultas, ambos fora dos pacotes publicados ([ADR 0014](adr/0014-synthetic-replay-boundaries-and-opt-in-mcp-exposure.md)).

## Onda 4 — Identidade visual

### 07 · Fundação visual

- Criar `@modular-cli/ui-core`, um núcleo visual puro (tokens, símbolos, `sanitize`, tabela, árvore, progresso e `renderBlocks`) compartilhado pela TUI e pelo host.
- Trocar `message` e `table` por um vocabulário fechado de blocos, desenhado pelo host com tema, `NO_COLOR` e largura; dar ao handler headless a porta `ui` (spinner e progresso em stderr); permitir comandos só com view, que falham com `TUI_REQUIRED` fora do terminal.
- **Conclusão** — módulos, exemplos e projeto gerado usando blocos e `ui`; paridade textual entre os componentes Ink e o renderizador do host; `--help` e `--version` continuam sem carregar `react` ou `ink` ([ADR 0016](adr/0016-host-owned-headless-presentation.md)).

### 08 · Addon showcase

- Um addon que mostra cada componente, bloco, spinner e barra de progresso como o host realmente os desenha, nos dois temas, com e sem cor e em várias larguras. Serve de implementação de referência e de fonte de demonstrações para a documentação. Implementado em `app/addons-examples/packages/showcase` ([README](../app/addons-examples/packages/showcase/README.md)).

### 09 · Modo watch

- Reexecutar o comando quando o código que ele carrega muda, para autores de addon na CLI instalada e para quem trabalha no código da CLI, incluindo os pacotes de `app/api` sem publicar a cada alteração.

### Depois

- Wrappers de agentes de código via ACP, só em modo TUI, sobre os componentes desta onda: [ideia registrada](ACP_WRAPPERS.md), sem change aberta.

## Pendências de validação

- Validar `linux-arm64`, `darwin-arm64`, `darwin-x64` e `win32-x64` em CI (hoje só `linux-x64` é testado de ponta a ponta).
- Confirmar se os serviços com Datadog APM aceitam W3C `tracecontext` (ADR 0006).

## Backlog futuro

- Hospedagem e publicação do site de documentação, edições traduzidas e versões históricas (fora do escopo da `add-documentation-site`).

- Política de addons servida por um server (adapter remoto do `PolicySourcePort`, ADR 0009).
- Temas do usuário em `themes/` no CLI home.
- Armazenamento do token no keychain do SO (adapter de `TokenStorePort`, ADR 0008).
- Integração real com o IdP corporativo: adapter `open` do `BrowserPort`, validação de ID token/`userinfo`, keychain (ADR 0008).
- Node.js SEA (single executable application) no lugar do runtime em pacote (ADR 0003).
- Instaladores nativos por SO como alternativa ao bootstrap via npm (ADR 0003).
- Separação de `app/api`, `app/core` e `app/addons-examples` em repositórios Git distintos.

## Histórico

As oito changes do ciclo inicial estão no [arquivo do OpenSpec](../openspec/changes/archive/). As decisões arquiteturais continuam nos [ADRs](adr/README.md).
