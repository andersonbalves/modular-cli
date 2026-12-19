import type { TuiViewProps } from "@modular-cli/sdk";
import { PromptInput, Stack, Text } from "@modular-cli/tui-components";

export const View = ({ onExit }: TuiViewProps) => (
  <Stack>
    <Text bold>Pergunte algo</Text>
    <PromptInput
      placeholder="Escreva e use @ para citar um arquivo"
      triggers={[
        {
          char: "@",
          provider: async (consulta) =>
            ["README.md", "src/main.ts"]
              .filter((arquivo) => arquivo.includes(consulta))
              .map((arquivo) => ({ label: arquivo, insertText: `@${arquivo}` })),
        },
      ]}
      onSubmit={() => onExit(0)}
    />
  </Stack>
);
