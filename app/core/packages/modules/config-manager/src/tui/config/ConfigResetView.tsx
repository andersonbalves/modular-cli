import type { ModuleContext } from "@modular-cli/module-api";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useState } from "react";

/** Interactive confirmation view for `config reset` (REQ-CFG-05). */
export const View = ({ context, onExit }: TuiViewProps) => {
  const mod = context as unknown as ModuleContext;
  const [status, setStatus] = useState<"prompt" | "resetting" | "done" | "error">("prompt");
  const [message, setMessage] = useState<string | undefined>(undefined);

  useInput((ch, key) => {
    if (status !== "prompt") return;
    if (key.escape || ch === "n" || ch === "N" || (key.ctrl && ch === "c")) {
      onExit(130);
      return;
    }
    if (key.return || ch === "y" || ch === "Y") {
      setStatus("resetting");
      void mod.settings.resetCliSettings({ confirmed: true }).then((res) => {
        if (res.isErr()) {
          setStatus("error");
          setMessage(res.error.message);
          onExit(exitCodeOf(res.error));
          return;
        }
        setStatus("done");
        setMessage(
          res.value.backupPath
            ? `Configuração redefinida. Backup salvo em ${res.value.backupPath}.`
            : "Configuração redefinida para os padrões.",
        );
        onExit(0);
      });
    }
  });

  return (
    <Stack>
      <Panel title="Redefinir configuração">
        {status === "prompt" ? (
          <Text>{`Mover ${mod.settings.configPath} para um backup e restaurar os padrões?`}</Text>
        ) : null}
        {status === "resetting" ? <Text>Redefinindo configuração...</Text> : null}
        {message !== undefined ? <Text>{message}</Text> : null}
      </Panel>
      {status === "prompt" ? (
        <KeyHintBar
          hints={[
            { key: "enter/y", label: "confirmar" },
            { key: "esc/n", label: "cancelar" },
          ]}
        />
      ) : null}
    </Stack>
  );
};
