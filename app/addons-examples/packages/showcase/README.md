# @modular-cli/addon-showcase

Vitrine viva da identidade visual: mostra cada componente de `@modular-cli/tui-components`, cada tipo de bloco de apresentação e cada comportamento da porta `ui` como o Host realmente os desenha. É também a implementação de referência de um addon que segue essa identidade. Só depende do SDK público e de `tui-components`.

![Galeria de componentes no terminal: a lista de componentes à esquerda, a prévia à direita e a troca de tema](../../../../docs/media/gallery.gif)

## Como rodar

A partir da raiz do repositório:

```sh
(cd app/addons-examples && pnpm install && pnpm run build)
export MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/showcase
task cli -- showcase catalog
task cli -- showcase gallery        # exige um terminal interativo
task cli -- showcase demo SelectList # um componente sozinho
```

Com o Verdaccio no ar (`task registry:up`), também dá para publicar e instalar: `task examples:publish:dev` e depois `task cli -- addon install @modular-cli/addon-showcase@dev`.

## Comandos

| Comando | O que faz |
| :--- | :--- |
| `showcase gallery` | Galeria interativa: lista cada componente com prévia ao vivo. Só abre em terminal interativo; em CI, com `--json` ou `--no-tui` falha com `VALIDATION/TUI_REQUIRED` (exit 2). |
| `showcase demo <Componente>` | Um componente sozinho, com foco e a largura do terminal; `esc` sai, e `q` também, exceto no `TextInput`. Nome desconhecido: `VALIDATION/UNKNOWN_COMPONENT` (exit 2) com os nomes válidos. Sem terminal interativo: `VALIDATION/TUI_REQUIRED` (exit 2). |
| `showcase catalog` | Tabela de tudo que a vitrine cobre e onde ver; com `--json`, `data` traz as entradas com resumo e props. |
| `showcase blocks [--kind <tipo>]` | Um exemplo de cada tipo de bloco, ou só do tipo pedido. Tipo desconhecido: `VALIDATION/INVALID_BLOCK_KIND` (exit 2). |
| `showcase progress [--steps N] [--delay MS] [--fail]` | Barra de progresso pela porta `ui` (padrão: 20 passos, 60 ms). `--delay 0` é imediato e determinístico. |
| `showcase spinner [--delay MS] [--fail]` | Spinner que termina em sucesso ou, com `--fail`, em falha. |
| `showcase errors --category <categoria>` | Falha de propósito: `validation`, `not-found`, `conflict`, `network`, `auth` ou `internal`, com mensagem e dica. Categoria desconhecida: `VALIDATION/INVALID_CATEGORY`. |

### Teclas da galeria

| Tecla | Efeito |
| :--- | :--- |
| `↑`/`↓` ou `j`/`k` | move a seleção |
| `enter` | entra na prévia; campos e animações respondem às próprias teclas |
| `esc` | volta à lista; na lista, sai com código 0 |
| `t` / `c` / `w` | alterna tema (escuro/claro), cor (sim/não) e largura (40, 60, 80, 120, auto) da prévia |
| `?` | ajuda |
| `ctrl+c` | cancela |

Os controles `t`, `c` e `w` valem só na lista e mudam apenas a prévia; a barra de teclas mostra os valores ativos. Com a prévia em foco, só `esc`, `ctrl+c` e `?` são da galeria.

## O que fica de fora, e por quê

- **`ctx.auth` não aparece.** A vitrine roda como addon `community` sem permissões (o manifesto não declara `permissions`), então não pode demonstrar a sessão do Host.
- `AddonErrorBoundary`, `mountTui` e `renderToString` são do Host e ficam fora da galeria, cada um com o motivo registrado em `src/domain/completeness.ts`. Providers, hooks e funções puras aparecem na página "Fundação" como texto.

## Catálogo e guarda de completude

`src/domain/catalog.ts` lista componentes, tipos de bloco e métodos de `ui`. O teste `completeness.contract.test.ts` falha quando `tui-components` ganha um export, o SDK ganha um tipo de bloco ou a porta `ui` ganha um método que o catálogo não cobre nem exclui com motivo, e também quando uma exclusão ficou velha.

## Requisitos

| ID | Comportamento | Evidência |
| :--- | :--- | :--- |
| REQ-SHOW-01 | só contrato público, sem permissões, passa em `verifyAddon` | `conformance.contract.test.tsx`, `index.test.ts` |
| REQ-SHOW-02 | sete comandos; `gallery` só com tela, `demo` com tela e falha headless, os demais headless e `--json` | `index.test.ts`, `showcase.handlers.test.ts` |
| REQ-SHOW-03 | catálogo completo ou exclusão com motivo | `completeness.contract.test.ts`, `catalog.test.ts` |
| REQ-SHOW-04 | navegação da galeria | `GalleryView.test.tsx`, `gallery.state.test.ts` |
| REQ-SHOW-05 | tema, cor e largura mudam só a prévia | `GalleryView.test.tsx`, `gallery.state.pbt.test.ts` |
| REQ-SHOW-06 | prévias interativas e animadas | `*.demos.test.tsx` |
| REQ-SHOW-07 | demonstrações headless | `showcase.handlers.test.ts`, `error-demos.test.ts` |
| REQ-SHOW-08 | dados fixos, sem efeitos | `block-samples.test.ts`, `showcase.handlers.test.ts` |
| REQ-SHOW-09 | disponível em desenvolvimento e publicado com os exemplos | `manifests.gate.test.ts`, `vitrine-de-componentes.feature` |
| REQ-SHOW-10 | `showcase demo` mostra um componente sozinho e sai com `esc`/`q` | `DemoView.test.tsx`, `demo.state.test.ts`, `showcase.handlers.test.ts`, `index.test.ts`, `catalog.test.ts`, `vitrine-de-componentes.feature` |
