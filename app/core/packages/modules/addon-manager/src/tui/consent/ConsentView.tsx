import type { ConsentPreview } from "@modular-cli/module-api";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useReducer } from "react";
import { createConsentState, reduceConsentState } from "./consent.state.js";

export interface ConsentViewProps {
  readonly preview: ConsentPreview;
  readonly onConfirm: (grantedEnv: readonly string[], grantedSpawn: readonly string[]) => void;
  readonly onCancel: () => void;
}

/** Interactive consent screen showing trust tier, origin, declared vs effective permissions and env checkboxes (REQ-INST-07). */
export const ConsentView = ({ preview, onConfirm, onCancel }: ConsentViewProps) => {
  const envVars = preview.declared.env ?? [];
  const executables = preview.declared.spawn ?? [];
  const rows = envVars.length + executables.length;
  const [state, dispatch] = useReducer(reduceConsentState, preview, createConsentState);

  useInput((input, key) => {
    if (key.upArrow) {
      dispatch({ type: "move", delta: -1, count: rows });
    } else if (key.downArrow) {
      dispatch({ type: "move", delta: 1, count: rows });
    } else if (input === " " && state.cursor < rows) {
      if (state.cursor < envVars.length) {
        dispatch({ type: "toggle", envName: envVars[state.cursor]! });
      } else {
        dispatch({ type: "toggleSpawn", name: executables[state.cursor - envVars.length]! });
      }
    } else if (key.return || input === "y" || input === "Y") {
      dispatch({ type: "confirm" });
      onConfirm([...state.selectedEnv], [...state.selectedSpawn]);
    } else if (key.escape || input === "n" || input === "N" || (key.ctrl && input === "c")) {
      dispatch({ type: "cancel" });
      onCancel();
    }
  });

  const ceilingWildcard = preview.ceiling.env.includes("*");
  const effectiveEnv = [...state.selectedEnv].filter(
    (v) => envVars.includes(v) && (ceilingWildcard || preview.ceiling.env.includes(v)),
  );
  const spawnCeiling = preview.ceiling.spawn;
  const effectiveSpawn = [...state.selectedSpawn].filter(
    (v) => executables.includes(v) && (spawnCeiling.includes("*") || spawnCeiling.includes(v)),
  );
  const originLabel = preview.resolvedHost
    ? `${preview.origin} (${preview.resolvedHost})`
    : preview.origin;

  return (
    <Stack>
      <Panel title={`Consentimento: ${preview.packageName}@${preview.version}`}>
        <Text>{`Confiança: ${preview.trustTier}`}</Text>
        <Text>{`Origem: ${originLabel}`}</Text>
        <Text>{`Declaradas: auth=${preview.declared.auth ? "sim" : "não"}, env=[${envVars.join(", ")}], executáveis=[${executables.join(", ")}]`}</Text>
        <Text>{`Efetivas: auth=${preview.effective.auth ? "sim" : "não"}, env=[${effectiveEnv.join(", ")}], executáveis=[${effectiveSpawn.join(", ")}]`}</Text>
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
        {executables.length > 0 ? (
          <Stack>
            <Text>Executáveis que o addon pode iniciar (espaço para alternar):</Text>
            {executables.map((name, idx) => {
              const checked = state.selectedSpawn.has(name);
              const pointer = envVars.length + idx === state.cursor ? ">" : " ";
              return <Text key={name}>{`${pointer} [${checked ? "x" : " "}] ${name}`}</Text>;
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
