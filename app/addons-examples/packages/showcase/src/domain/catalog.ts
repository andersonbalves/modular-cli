/** Everything the showcase covers, as plain data (REQ-SHOW-03). Importable without React. */

export type EntryKind = "component" | "block" | "ui";

export interface CatalogEntry {
  /** Component: its export name. Block: `block:<kind>`. Ui: `ui:<method>`. */
  readonly id: string;
  readonly kind: EntryKind;
  readonly title: string;
  /** One sentence, PT-BR. */
  readonly summary: string;
  /** The props (component) or fields (block) it accepts, hand-written. */
  readonly props: readonly string[];
  /** The command that shows it. */
  readonly where: string;
}

const component = (id: string, summary: string, props: readonly string[]): CatalogEntry => ({
  id,
  kind: "component",
  title: id,
  summary,
  props,
  where: `showcase demo ${id}`,
});

const block = (kind: string, summary: string, props: readonly string[]): CatalogEntry => ({
  id: `block:${kind}`,
  kind: "block",
  title: kind,
  summary,
  props,
  where: `showcase blocks --kind ${kind}`,
});

const ui = (method: string, summary: string, props: readonly string[]): CatalogEntry => ({
  id: `ui:${method}`,
  kind: "ui",
  title: `ui.${method}`,
  summary,
  props,
  where: `showcase ${method}`,
});

export const COMPONENT_ENTRIES: readonly CatalogEntry[] = [
  component("Stack", "Empilha os filhos, um sob o outro.", ["gap"]),
  component("Row", "Coloca os filhos lado a lado.", ["gap"]),
  component("Panel", "Moldura com título e cor de borda semântica.", ["title", "tone"]),
  component("Divider", "Linha horizontal da largura do contêiner.", []),
  component("KeyHintBar", "Barra com as teclas que funcionam na tela.", ["hints"]),
  component("Text", "Texto colorido por token semântico, nunca por cor literal.", ["tone", "bold"]),
  component("Badge", "Etiqueta curta de estado.", ["kind"]),
  component("StatusAlert", "Linha de status; símbolo e rótulo carregam o sentido sem cor.", [
    "kind",
  ]),
  component("Spinner", "Indicador animado de trabalho em andamento.", ["label"]),
  component("DataTable", "Tabela que sempre cabe no terminal.", ["columns", "rows", "width"]),
  component("TreeView", "Árvore com ramos indentados.", ["nodes"]),
  component("ProgressBar", "Barra de progresso; sem total, fica indeterminada e anima.", [
    "value",
    "total",
    "label",
    "width",
  ]),
  component("TaskList", "Tarefas com um estado cada; a que roda é animada.", ["items", "width"]),
  component("SelectList", "Lista de escolha única.", [
    "items",
    "onSelect",
    "visibleCount",
    "isFocused",
  ]),
  component("MultiSelectList", "Lista de escolha múltipla.", [
    "items",
    "onSubmit",
    "initialSelected",
    "visibleCount",
    "isFocused",
  ]),
  component("TextInput", "Campo de texto de uma linha.", [
    "initialValue",
    "placeholder",
    "onChange",
    "onSubmit",
    "isFocused",
  ]),
  component("PromptInput", "Campo de prompt multilinha, com histórico e completion por gatilhos.", [
    "onSubmit",
    "placeholder",
    "triggers",
    "maxItems",
    "isFocused",
  ]),
  component("Markdown", "Markdown com tokens semânticos, que cabe no terminal.", [
    "children",
    "width",
  ]),
  component("DiffView", "Diferença entre dois textos em hunks com números de linha.", [
    "path",
    "oldText",
    "newText",
    "context",
    "maxLines",
    "width",
  ]),
  component("Collapsible", "Resumo de uma linha que expande para mostrar os filhos.", [
    "summary",
    "expanded",
    "hiddenLines",
  ]),
  component("ScrollView", "Área que mostra o fim do conteúdo e rola com pgup e pgdown.", [
    "active",
  ]),
];

export const BLOCK_ENTRIES: readonly CatalogEntry[] = [
  block("status", "Linha de status com nível.", ["level", "text"]),
  block("text", "Parágrafo, com tom opcional.", ["text", "tone"]),
  block("table", "Tabela de colunas e linhas.", ["columns", "rows"]),
  block("tree", "Árvore de rótulos.", ["nodes"]),
  block("keyValue", "Pares chave e valor alinhados.", ["entries"]),
  block("section", "Agrupa blocos sob um título, até três níveis.", ["title", "blocks"]),
  block("list", "Lista, ordenada ou não.", ["items", "ordered"]),
  block("code", "Trecho de código.", ["text", "language"]),
];

export const UI_ENTRIES: readonly CatalogEntry[] = [
  ui("spinner", "Spinner em stderr que termina em sucesso, falha ou some.", [
    "update",
    "succeed",
    "fail",
    "stop",
  ]),
  ui("progress", "Barra de progresso em stderr, de um total de passos.", [
    "advance",
    "set",
    "done",
    "fail",
  ]),
];

export const CATALOG: readonly CatalogEntry[] = [
  ...COMPONENT_ENTRIES,
  ...BLOCK_ENTRIES,
  ...UI_ENTRIES,
];

export const entriesOfKind = (kind: EntryKind): readonly CatalogEntry[] =>
  CATALOG.filter((entry) => entry.kind === kind);

export const findEntry = (id: string): CatalogEntry | undefined =>
  CATALOG.find((entry) => entry.id === id);
