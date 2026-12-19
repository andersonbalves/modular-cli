import type { TuiViewProps } from "@modular-cli/sdk";
import { Stack, Text, TextInput } from "@modular-cli/tui-components";

export const View = ({ onExit }: TuiViewProps) => (
  <Stack>
    <Text bold>Nome da skill</Text>
    <TextInput
      placeholder="revisao-de-codigo"
      onSubmit={(nome) => onExit(nome.trim() === "" ? 2 : 0)}
    />
  </Stack>
);
