import type { TuiViewProps } from "@modular-cli/sdk";
import {
  KeyHintBar,
  Panel,
  Stack,
  StatusAlert,
  TextInput,
  useKeybindings,
} from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useState } from "react";
import { askExitCode, initialAskState, submitName } from "./ask-view.state.js";

export const View = ({ input, onExit }: TuiViewProps) => {
  const [state, setState] = useState(() => initialAskState(input.args["name"]));
  const exit = () => onExit(askExitCode(state));

  useKeybindings({
    q: () => {
      // While editing, "q" belongs to the text field.
      if (state.status === "done") exit();
    },
  });
  useInput((_input, key) => {
    if (key.escape) exit();
  });

  return (
    <Stack>
      <Panel title="Qual é o seu nome?">
        {state.status === "done" ? (
          <StatusAlert kind="success">{state.greeting}</StatusAlert>
        ) : (
          <TextInput
            placeholder="Digite e pressione enter"
            onSubmit={(value) => setState(submitName(value))}
          />
        )}
        {state.status === "editing" && state.error ? (
          <StatusAlert kind="error">{state.error.message}</StatusAlert>
        ) : null}
      </Panel>
      <KeyHintBar
        hints={
          state.status === "done"
            ? [{ key: "q/esc", label: "sair" }]
            : [
                { key: "enter", label: "confirmar" },
                { key: "esc", label: "sair" },
              ]
        }
      />
    </Stack>
  );
};
