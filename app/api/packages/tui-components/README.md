# @modular-cli/tui-components

Design system de terminal (Ink) para addons e módulos: tema, atalhos, componentes, barreira de erro e montagem.

![Galeria de componentes no terminal: a lista de componentes à esquerda, a prévia à direita e a troca de tema](../../../../docs/media/gallery.gif)

**Dependências permitidas:** `@modular-cli/sdk` (verificado por `pnpm run boundaries`). `react` e `ink` são **peer dependencies**: a CLI usa uma única instância e ela renderiza todas as telas.

## Uma tela

`src/greet.tui.tsx`

```tsx
import type { TuiViewProps } from "@modular-cli/sdk";
import { KeyHintBar, Panel, StatusAlert, Text, TextInput } from "@modular-cli/tui-components";

export const View = ({ onExit }: TuiViewProps) => (
  <Panel title="Hello">
    <Text>Qual é o seu nome?</Text>
    <TextInput placeholder="nome" onSubmit={() => onExit(0)} />
    <StatusAlert kind="info">Pressione enter para cumprimentar.</StatusAlert>
    <KeyHintBar hints={[{ key: "enter", label: "confirmar" }]} />
  </Panel>
);
```

A CLI monta a tela com `mountTui` (resolve com o código de saída informado em `onExit`; `ctrl+c` resolve 130; erro de renderização resolve 1 e mostra um painel PT-BR com o id do addon). Para texto estático, em saída headless e em testes, use `renderToString`.

## Componentes

| Grupo | Componentes |
| :--- | :--- |
| Layout | `Stack`, `Row`, `Panel`, `Divider`, `KeyHintBar` |
| Exibição | `Text`, `Badge`, `StatusAlert`, `Spinner`, `DataTable`, `TreeView` |
| Entrada | `SelectList`, `MultiSelectList`, `TextInput` |
| Infra | `ThemeProvider`, `KeymapProvider`, `AddonErrorBoundary`, `mountTui`, `renderToString` |

As cores vêm só de **tokens semânticos** (`text.primary`, `status.error`, `accent`, …) resolvidos no tema ativo (`dark` e `light`; nome desconhecido cai em `dark`). Com `NO_COLOR` ou terminal sem cor, os tokens não produzem cor e o estado continua legível por símbolo e texto (`✖ Erro:`). `DataTable` sempre cabe na largura do terminal.

## Atalhos globais

`ctrl+c` (cancelar), `esc` (voltar) e `?` (ajuda) são reservados. Registrar uma dessas teclas com `useKeybindings` não tem efeito e é informado em `onConflict` com o id do addon e a tecla. Para trabalho cancelável, `useCancelableAction().run(async (signal) => …)` aborta o `signal` no `ctrl+c` e resolve `CANCELLED/OPERATION_CANCELLED`.

## Testes

`ink-testing-library` cobre a interação (`stdin.write`). Para o teste do addon como um todo, veja o `@modular-cli/sdk/testing` e o exemplo do README do SDK.

## Comandos

A partir da raiz do projeto:

```sh
pnpm --filter @modular-cli/tui-components run build
```
