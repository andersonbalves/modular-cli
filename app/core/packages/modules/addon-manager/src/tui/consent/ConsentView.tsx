import type { ConsentPreview } from "@modular-cli/module-api";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useReducer } from "react";
import { createConsentState, reduceConsentState } from "./consent.state.js";

export interface ConsentViewProps {
  readonly preview: ConsentPreview;
  readonly onConfirm: (grantedEnv: readonly string[]) => void;
  readonly onCancel: () => void;
}

/** Interactive consent screen showing trust tier, origin, declared vs effective permissions and env checkboxes (REQ-INST-07). */
export const ConsentView = ({ preview, onConfirm, onCancel }: ConsentViewProps) => {
  const envVars = preview.declared.env ?? [];
  const [state, dispatch] = useReducer(reduceConsentState, preview, createConsentState);

  useInput((input, key) => {
    if (key.upArrow) {
      dispatch({ type: "move", delta: -1, envCount: envVars.length });
    } else if (key.downArrow) {
      dispatch({ type: "move", delta: 1, envCount: envVars.length });
    } else if (input === " " && envVars[state.cursor] !== undefined) {
      dispatch({ type: "toggle", envName: envVars[state.cursor]! });
    } else if (key.return || input === "y" || input === "Y") {
      dispatch({ type: "confirm" });
      onConfirm([...state.selectedEnv]);
    } else if (key.escape || input === "n" || input === "N" || (key.ctrl && input === "c")) {
      dispatch({ type: "cancel" });
      onCancel();
    }
  });

  const ceilingWildcard = preview.ceiling.env.includes("*");
  const effectiveEnv = [...state.selectedEnv].filter(
    (v) => envVars.includes(v) && (ceilingWildcard || preview.ceiling.env.includes(v)),
  );
  const originLabel = preview.resolvedHost
    ? `${preview.origin} (${preview.resolvedHost})`
    : preview.origin;

  return (
    <Stack>
      <Panel title={`Consentimento: ${preview.packageName}@${preview.version}`}>
        <Text>{`Confiança: ${preview.trustTier}`}</Text>
        <Text>{`Origem: ${originLabel}`}</Text>
        <Text>{`Declaradas: auth=${preview.declared.auth ? "sim" : "não"}, env=[${envVars.join(", ")}]`}</Text>
        <Text>{`Efetivas: auth=${preview.effective.auth ? "sim" : "não"}, env=[${effectiveEnv.join(", ")}]`}</Text>
        {envVars.length > 0 ? (
          <Stack>
            <Text>Variáveis de ambiente (espaço para alternar):</Text>
            {envVars.map((envName, idx) => {
              const checked = state.selectedEnv.has(envName);
              const pointer = idx === state.cursor ? ">" : " ";
              return <Text key={envName}>{`${pointer} [${checked ? "x" : " "}] ${envName}`}</Text>;
            })}
          </Stack>
        ) : null}
      </Panel>
      <KeyHintBar
        hints={[
          { key: "↑/↓", label: "navegar" },
          { key: "espaço", label: "marcar" },
          { key: "enter", label: "confirmar" },
          { key: "esc", label: "cancelar" },
        ]}
      />
    </Stack>
  );
};
