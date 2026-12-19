import type { TuiViewProps } from "@modular-cli/sdk";
import { SelectList, Stack, Text } from "@modular-cli/tui-components";
import { useState } from "react";

export const View = ({ onExit }: TuiViewProps) => {
  const [ambiente, setAmbiente] = useState<string>();
  return (
    <Stack>
      <Text bold>Qual ambiente?</Text>
      <SelectList
        items={[
          { label: "Desenvolvimento", value: "dev" },
          { label: "Produção", value: "prod", hint: "pede confirmação" },
        ]}
        onSelect={(valor) => {
          setAmbiente(valor);
          onExit(0);
        }}
      />
      {ambiente === undefined ? null : <Text tone="text.muted">{`Escolhido: ${ambiente}`}</Text>}
    </Stack>
  );
};
