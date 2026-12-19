import type { TuiViewProps } from "@modular-cli/sdk";
import { MultiSelectList, Stack, Text } from "@modular-cli/tui-components";
import { useState } from "react";

export const View = ({ onExit }: TuiViewProps) => {
  const [escolhidas, setEscolhidas] = useState<readonly string[]>([]);
  return (
    <Stack>
      <Text bold>Quais skills ativar?</Text>
      <MultiSelectList
        items={[
          { label: "revisao-de-codigo", value: "revisao-de-codigo" },
          { label: "testes", value: "testes" },
        ]}
        initialSelected={[0]}
        onSubmit={(valores) => {
          setEscolhidas(valores);
          onExit(0);
        }}
      />
      <Text tone="text.muted">{`${escolhidas.length} escolhidas`}</Text>
    </Stack>
  );
};
