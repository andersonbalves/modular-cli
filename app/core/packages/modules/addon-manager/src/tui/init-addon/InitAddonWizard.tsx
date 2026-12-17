import type { ModuleContext } from "@modular-cli/module-api";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useReducer, useState } from "react";
import { runInitAddonFlow } from "../../application/addon-manager.flows.js";
import { createInitWizardState, reduceInitWizardState } from "./init-addon.state.js";

/** Interactive TUI wizard for `init addon` (REQ-SCAF-02). */
export const View = ({ input, context, onExit }: TuiViewProps) => {
  const mod = context as unknown as ModuleContext;
  const directory =
    typeof input.args["directory"] === "string" ? input.args["directory"] : "./my-addon";
  const [state, dispatch] = useReducer(reduceInitWizardState, {}, () =>
    createInitWizardState({
      ...(typeof input.options["id"] === "string" ? { id: input.options["id"] } : {}),
      ...(typeof input.options["package"] === "string"
        ? { packageName: input.options["package"] }
        : {}),
      ...(typeof input.options["description"] === "string"
        ? { description: input.options["description"] }
        : {}),
      ...(typeof input.options["prefix"] === "string"
        ? { commandPrefix: input.options["prefix"] }
        : {}),
    }),
  );
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);

  const activeFieldValue = (): string | undefined => {
    if (state.step === "id") return state.id;
    if (state.step === "package") return state.packageName;
    if (state.step === "description") return state.description;
    if (state.step === "prefix") return state.commandPrefix;
    return undefined;
  };

  useInput((ch, key) => {
    if (key.escape || (key.ctrl && ch === "c")) {
      onExit(130);
      return;
    }
    if (key.leftArrow || (key.shift && key.tab)) {
      dispatch({ type: "back" });
      return;
    }
    if (key.return) {
      if (state.step === "confirm") {
        void runInitAddonFlow(mod, {
          directory,
          id: state.id,
          packageName: state.packageName,
          description: state.description,
          commandPrefix: state.commandPrefix,
        }).then((res) => {
          if (res.isErr()) {
            setErrorMessage(res.error.message);
            onExit(exitCodeOf(res.error));
            return;
          }
          dispatch({ type: "finish" });
          onExit(0);
        });
      } else {
        dispatch({ type: "next" });
      }
      return;
    }
    const current = activeFieldValue();
    if (current === undefined) return;
    if (key.backspace || key.delete) {
      dispatch({ type: "set_field", value: current.slice(0, -1) });
      return;
    }
    if (!key.ctrl && !key.meta && ch.length > 0) {
      dispatch({ type: "set_field", value: current + ch });
    }
  });

  return (
    <Stack>
      <Panel title={`Criar addon em ${directory}`}>
        <Text>{`ID: ${state.id}`}</Text>
        <Text>{`Pacote: ${state.packageName}`}</Text>
        <Text>{`Descrição: ${state.description}`}</Text>
        <Text>{`Prefixo: ${state.commandPrefix}`}</Text>
        <Text>{`Etapa atual: ${state.step}`}</Text>
        {errorMessage ? <Text>{errorMessage}</Text> : null}
      </Panel>
      <KeyHintBar
        hints={[
          { key: "enter", label: state.step === "confirm" ? "criar" : "avançar" },
          { key: "esc", label: "cancelar" },
        ]}
      />
    </Stack>
  );
};
