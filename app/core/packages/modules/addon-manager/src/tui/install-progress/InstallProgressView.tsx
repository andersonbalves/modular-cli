import type { ModuleContext, PreparedOperation } from "@modular-cli/module-api";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useEffect, useReducer, useRef } from "react";
import { ConsentView } from "../consent/ConsentView.js";
import {
  createInstallProgressState,
  reduceInstallProgressState,
} from "./install-progress.state.js";

/** Interactive TUI view for `addon install` showing preparation, consent and commit phases (REQ-INST-07/14). */
export const View = ({ input, context, onExit }: TuiViewProps) => {
  const mod = context as unknown as ModuleContext;
  const spec = typeof input.args["spec"] === "string" ? input.args["spec"] : "";
  const registry =
    typeof input.options["registry"] === "string" ? input.options["registry"] : undefined;
  const [state, dispatch] = useReducer(
    reduceInstallProgressState,
    spec,
    createInstallProgressState,
  );
  const preparedRef = useRef<PreparedOperation | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void mod.addons
      .prepareInstall({ spec, ...(registry === undefined ? {} : { registry }) })
      .then(async (res) => {
        if (!active) return;
        if (res.isErr()) {
          dispatch({ type: "failed", error: res.error });
          onExit(exitCodeOf(res.error));
          return;
        }
        preparedRef.current = res.value;
        dispatch({ type: "prepared", prepared: res.value });
        if (!res.value.previews.some((p) => p.requiresConsent)) {
          const committed = await mod.addons.commit(res.value);
          if (!active) return;
          if (committed.isErr()) {
            dispatch({ type: "failed", error: committed.error });
            onExit(exitCodeOf(committed.error));
            return;
          }
          dispatch({ type: "committed", installed: committed.value });
          onExit(0);
        }
      });
    return () => {
      active = false;
    };
  }, [mod, spec, registry, onExit]);

  useInput((ch, key) => {
    if ((key.ctrl && ch === "c") || key.escape) {
      if (state.phase === "preparing" || state.phase === "consent") {
        dispatch({ type: "cancelled" });
        const pending = preparedRef.current;
        if (pending) void mod.addons.abort(pending);
        onExit(130);
      }
    }
  });

  if (state.phase === "consent" && state.prepared.previews[0] !== undefined) {
    return (
      <ConsentView
        preview={state.prepared.previews[0]}
        onConfirm={(grantedEnv, grantedSpawn) => {
          dispatch({ type: "commit_started", prepared: state.prepared });
          void mod.addons
            .commit(state.prepared, {
              interactive: true,
              accepted: true,
              grantEnv: grantedEnv,
              grantSpawn: grantedSpawn,
            })
            .then((res) => {
              if (res.isErr()) {
                dispatch({ type: "failed", error: res.error });
                onExit(exitCodeOf(res.error));
                return;
              }
              dispatch({ type: "committed", installed: res.value });
              onExit(0);
            });
        }}
        onCancel={() => {
          dispatch({ type: "cancelled" });
          void mod.addons.abort(state.prepared).then(() => onExit(130));
        }}
      />
    );
  }

  return (
    <Stack>
      <Panel title={`Instalar ${spec}`}>
        {state.phase === "preparing" ? <Text>Preparando instalação...</Text> : null}
        {state.phase === "committing" ? <Text>Confirmando instalação...</Text> : null}
        {state.phase === "done" ? (
          <Text>{`Instalado: ${state.installed.map((i) => `${i.packageName}@${i.version}`).join(", ")}`}</Text>
        ) : null}
        {state.phase === "cancelled" ? <Text>Operação cancelada.</Text> : null}
        {state.phase === "error" ? <Text>{state.error.message}</Text> : null}
      </Panel>
    </Stack>
  );
};
