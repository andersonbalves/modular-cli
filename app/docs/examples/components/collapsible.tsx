import type { TuiViewProps } from "@modular-cli/sdk";
import { Collapsible, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useState } from "react";

export const View = (_props: TuiViewProps) => {
  const [expanded, setExpanded] = useState(false);
  useInput((_input, key) => key.return && setExpanded((valor) => !valor));
  return (
    <Collapsible summary="Pensando" expanded={expanded} hiddenLines={1}>
      <Text>Li o arquivo antes de editar.</Text>
    </Collapsible>
  );
};
