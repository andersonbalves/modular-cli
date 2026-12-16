import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";

export function PathConsent({
  bin,
  onDone,
}: {
  readonly bin: string;
  readonly onDone: (accepted: boolean) => void;
}) {
  useInput((input, key) => {
    if (key.return || input.toLowerCase() === "y" || input.toLowerCase() === "s") onDone(true);
    else if (key.escape || input.toLowerCase() === "n" || (key.ctrl && input === "c"))
      onDone(false);
  });
  return (
    <Stack>
      <Panel title="Configurar PATH">
        <Text>{`Adicionar ${bin} ao PATH do usuário?`}</Text>
      </Panel>
      <KeyHintBar
        hints={[
          { key: "enter/s", label: "aceitar" },
          { key: "esc/n", label: "recusar" },
        ]}
      />
    </Stack>
  );
}
