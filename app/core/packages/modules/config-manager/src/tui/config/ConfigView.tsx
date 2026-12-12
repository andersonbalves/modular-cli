import type { ModuleContext } from "@modular-cli/module-api";
import type { TuiViewProps } from "@modular-cli/sdk";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";

/** Interactive view displaying effective CLI configuration and file path (REQ-CFG-01). */
export const View = ({ context, onExit }: TuiViewProps) => {
  const mod = context as unknown as ModuleContext;
  const rows = mod.settings.cliWithSources();

  useInput((ch, key) => {
    if (key.escape || ch === "q" || (key.ctrl && ch === "c")) {
      onExit(0);
    }
  });

  return (
    <Stack>
      <Panel title="Configuração da CLI">
        <Text>{`Arquivo: ${mod.settings.configPath}`}</Text>
        {rows.map((row) => (
          <Text key={row.key}>{`${row.key} = ${String(row.value)} (${row.source})`}</Text>
        ))}
      </Panel>
      <KeyHintBar hints={[{ key: "q/esc", label: "sair" }]} />
    </Stack>
  );
};
