import type { ModuleContext, PreparedOperation } from "@modular-cli/module-api";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { useEffect, useReducer, useRef, useState } from "react";
import { ConsentView } from "../consent/ConsentView.js";
import {
  createInstallProgressState,
  reduceInstallProgressState,
} from "./install-progress.state.js";

/** Interactive TUI view for `addon update` showing preparation, consent and commit phases (REQ-INST-07/09). */
export const View = ({ input, context, onExit }: TuiViewProps) => {
  const mod = context as unknown as ModuleContext;
  const packageName = typeof input.args["package"] === "string" ? input.args["package"] : undefined;
  const registry =
    typeof input.options["registry"] === "string" ? input.options["registry"] : undefined;
  const [state, dispatch] = useReducer(
    reduceInstallProgressState,
    packageName ?? "todos os addons",
    createInstallProgressState,
  );
  const [noUpdates, setNoUpdates] = useState(false);
  const preparedRef = useRef<PreparedOperation | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void mod.addons
      .prepareUpdate(packageName, registry === undefined ? {} : { registry })
      .then(async (res) => {
        if (!active) return;
        if (res.isErr()) {
          dispatch({ type: "failed", error: res.error });
          onExit(exitCodeOf(res.error));
          return;
        }
        if (res.value === null) {
          setNoUpdates(true);
          onExit(0);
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
  }, [mod, packageName, registry, onExit]);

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

  if (noUpdates) {
    return (
      <Stack>
        <Panel title="Atualizar addons">
          <Text>Nenhuma atualização disponível.</Text>
        </Panel>
      </Stack>
    );
  }

  const consentPreview =
    state.phase === "consent"
      ? (state.prepared.previews.find((p) => p.requiresConsent) ?? state.prepared.previews[0])
      : undefined;

  if (state.phase === "consent" && consentPreview !== undefined) {
    return (
      <ConsentView
        preview={consentPreview}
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
      <Panel title={`Atualizar ${packageName ?? "todos os addons"}`}>
        {state.phase === "preparing" ? <Text>Preparando atualização...</Text> : null}
        {state.phase === "committing" ? <Text>Confirmando atualização...</Text> : null}
        {state.phase === "done" ? (
          <Text>{`Atualizado: ${state.installed.map((i) => `${i.packageName}@${i.version}`).join(", ")}`}</Text>
        ) : null}
        {state.phase === "cancelled" ? <Text>Operação cancelada.</Text> : null}
        {state.phase === "error" ? <Text>{state.error.message}</Text> : null}
      </Panel>
    </Stack>
  );
};
