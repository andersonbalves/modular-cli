import {
  Collapsible,
  DiffView,
  Markdown,
  PromptInput,
  Stack,
  Text,
  type CompletionTrigger,
} from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useState } from "react";
import type { DemoProps } from "./demo-types.js";

const FILES = ["README.md", "src/index.ts", "src/main.ts"];

const TRIGGERS: readonly CompletionTrigger[] = [
  {
    char: "@",
    provider: (query) =>
      Promise.resolve(
        FILES.filter((file) => file.toLowerCase().includes(query.toLowerCase())).map((file) => ({
          label: file,
          insertText: `@${file}`,
          detail: "arquivo",
        })),
      ),
  },
];

export const PromptInputDemo = ({ focused }: Partial<DemoProps>) => {
  const [sent, setSent] = useState<string>();
  return (
    <Stack>
      <PromptInput
        placeholder="Escreva e use @ para citar um arquivo"
        triggers={TRIGGERS}
        onSubmit={setSent}
        isFocused={focused === true}
      />
      <Text tone="text.muted">
        {sent === undefined ? "Nada enviado ainda." : `Enviado: ${sent.trim()}`}
      </Text>
    </Stack>
  );
};

const MARKDOWN = [
  "# Título",
  "",
  "Texto com **negrito**, *itálico* e `código`.",
  "",
  "- um item",
  "- outro item",
  "",
  "> uma citação",
  "",
  "```ts",
  "const resposta = 42;",
  "```",
].join("\n");

export const MarkdownDemo = () => <Markdown>{MARKDOWN}</Markdown>;

const OLD = ["const a = 1;", "const b = 2;", "const c = 3;", "export { a, b, c };"].join("\n");
const NEW = ["const a = 1;", "const b = 20;", "const c = 3;", "export { a, b, c };"].join("\n");

export const DiffViewDemo = () => (
  <DiffView path="src/valores.ts" oldText={OLD} newText={NEW} context={1} />
);

export const CollapsibleDemo = ({ focused }: Partial<DemoProps>) => {
  const [expanded, setExpanded] = useState(false);
  useInput((_input, key) => key.return && setExpanded((value) => !value), {
    isActive: focused === true,
  });
  return (
    <Stack>
      <Collapsible summary="Pensando" expanded={expanded} hiddenLines={2}>
        <Text>Li o arquivo.</Text>
        <Text>Escolhi a menor mudança.</Text>
      </Collapsible>
      <Text tone="text.muted">enter alterna.</Text>
    </Stack>
  );
};
