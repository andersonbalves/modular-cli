import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { decodeTuiPreviews } from "../../../domain/documentation/reference/tui-previews.ts";

type Tui = typeof import("../../../../../api/packages/tui-components/dist/index.js");
type React = typeof import("react");
type Fixture = (tui: Tui, h: React["createElement"]) => React.ReactNode;

const columns = [
  { key: "addon", header: "Addon" },
  { key: "state", header: "Estado" },
];

const fixtures: { symbol: string; label: string; render: Fixture; setup?: string }[] = [
  {
    symbol: "DataTable",
    label: "Com dados",
    render: ({ DataTable }, h) =>
      h(DataTable, { columns, rows: [{ addon: "skills", state: "Ativo" }], width: 32 }),
    setup: `const columns = ${JSON.stringify(columns)};`,
  },
  {
    symbol: "DataTable",
    label: "Sem dados",
    render: ({ DataTable }, h) => h(DataTable, { columns, rows: [], width: 32 }),
    setup: `const columns = ${JSON.stringify(columns)};`,
  },
  {
    symbol: "Badge",
    label: "Estado de sucesso",
    render: ({ Badge }, h) => h(Badge, { kind: "success" }, "Ativo"),
  },
  {
    symbol: "Text",
    label: "Mensagem de erro",
    render: ({ Text }, h) => h(Text, { tone: "status.error" }, "Falha"),
  },
  {
    symbol: "TreeView",
    label: "Árvore de arquivos",
    render: ({ TreeView }, h) =>
      h(TreeView, { nodes: [{ label: "src", children: [{ label: "index.ts" }] }] }),
  },
  {
    symbol: "StatusAlert",
    label: "Confirmação",
    render: ({ StatusAlert }, h) => h(StatusAlert, { kind: "success" }, "Configuração salva"),
  },
  {
    symbol: "Spinner",
    label: "Primeiro quadro",
    render: ({ Spinner }, h) => h(Spinner, { label: "Carregando" }),
  },
  {
    symbol: "Panel",
    label: "Painel com título",
    render: ({ Panel, Text }, h) =>
      h(Panel, { title: "Skills" }, h(Text, {}, "1 skill disponível")),
  },
  { symbol: "Divider", label: "Separador", render: ({ Divider }, h) => h(Divider) },
  {
    symbol: "Stack",
    label: "Em coluna",
    render: ({ Stack, Text }, h) =>
      h(Stack, { gap: 1 }, h(Text, {}, "Skills"), h(Text, {}, "Devin")),
  },
  {
    symbol: "Row",
    label: "Em linha",
    render: ({ Row, Text }, h) => h(Row, { gap: 2 }, h(Text, {}, "Skills"), h(Text, {}, "Ativo")),
  },
  {
    symbol: "KeyHintBar",
    label: "Atalhos",
    render: ({ KeyHintBar }, h) =>
      h(KeyHintBar, {
        hints: [
          { key: "enter", label: "confirmar" },
          { key: "esc", label: "voltar" },
        ],
      }),
  },
  {
    symbol: "TextInput",
    label: "Campo preenchido",
    render: ({ TextInput }, h) => h(TextInput, { initialValue: "Ana", isFocused: false }),
  },
  {
    symbol: "PromptInput",
    label: "Campo vazio",
    render: ({ PromptInput }, h) =>
      h(PromptInput, { placeholder: "Pergunte algo", onSubmit: () => {}, isFocused: false }),
  },
  {
    symbol: "Markdown",
    label: "Título, lista e código",
    render: ({ Markdown }, h) =>
      h(Markdown, {
        width: 40,
        children: "# Título\n\n- um\n- dois\n\n```ts\nconst a = 1;\n```",
      }),
  },
  {
    symbol: "DiffView",
    label: "Uma linha alterada",
    render: ({ DiffView }, h) =>
      h(DiffView, {
        path: "a.ts",
        oldText: "const b = 2;\n",
        newText: "const b = 20;\n",
        width: 40,
      }),
  },
  {
    symbol: "Collapsible",
    label: "Expandido",
    render: ({ Collapsible, Text }, h) =>
      h(Collapsible, { summary: "Pensando", expanded: true }, h(Text, {}, "Li o arquivo.")),
  },
  {
    symbol: "MultiSelectList",
    label: "Um item marcado",
    render: ({ MultiSelectList }, h) =>
      h(MultiSelectList, {
        isFocused: false,
        initialSelected: [1],
        onSubmit: () => {},
        items: [
          { label: "Skills", value: "skills" },
          { label: "Devin", value: "devin" },
        ],
      }),
  },
  {
    symbol: "SelectList",
    label: "Seleção inicial",
    render: ({ SelectList }, h) =>
      h(SelectList, {
        isFocused: false,
        onSelect: () => {},
        items: [
          { label: "Skills", value: "skills" },
          { label: "Devin", value: "devin" },
        ],
      }),
  },
];

export async function captureTuiPreviews(root: string, output: string) {
  const pkg = join(root, "app/api/packages/tui-components");
  const entry = join(pkg, "dist/index.js");
  const requireFromPackage = createRequire(join(pkg, "package.json"));
  const tui: Tui = await import(pathToFileURL(entry).href);
  const { createElement }: React = requireFromPackage("react");
  const examples = fixtures.map(({ symbol, label, render, setup }) => {
    const frame = tui.renderToString(render(tui, createElement), {
      columns: 44,
      colorEnabled: false,
    });
    const expression = render
      .toString()
      .replace(
        /^\(\{\s*(.*?)\s*\},\s*h\)\s*=>\s*/,
        (_, names: string) =>
          `import { ${names} } from "@modular-cli/tui-components";\nimport { createElement as h } from "react";\n\n${setup ? setup + "\n" : ""}`,
      );
    return { symbol, label, frame, source: expression };
  });
  decodeTuiPreviews(examples);
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "tui-previews.json"), JSON.stringify(examples, null, 2) + "\n");
}

export async function captureSelection(root: string, output: string, signal: AbortSignal) {
  const { captureProcess, asciicast } = await import("../capture/observe.ts");
  const docs = join(root, "app/docs");
  const script = join(docs, "scenarios/fixtures/select-list.mjs");
  const pkg = join(root, "app/api/packages/tui-components/dist/index.js");
  const recording = await captureProcess(
    script,
    docs,
    { TERM: "xterm-256color", NODE_ENV: "production" },
    {
      id: "select-list-preview",
      command: "modular-cli",
      mode: "replay",
      argv: [pkg],
      columns: 44,
      rows: 8,
      deadlineMs: 10000,
      input: [
        { after: "❯ Skills", text: "\x1b[B" },
        { after: "❯ Devin", text: "\r" },
      ],
      expected: ["❯ Skills", "❯ Devin", "Selecionado: devin"],
      exitCode: 0,
    },
    signal,
  );
  const transcript = [
    ...new Set(recording.screens.map((screen) => screen.trimEnd()).filter(Boolean)),
  ].join("\n\n");
  await Promise.all([
    writeFile(join(output, "select-list.cast"), asciicast(recording, "SelectList")),
    writeFile(join(output, "select-list.transcript.txt"), transcript),
    writeFile(join(output, "select-list.source.txt"), await readFile(script, "utf8")),
  ]);
}
