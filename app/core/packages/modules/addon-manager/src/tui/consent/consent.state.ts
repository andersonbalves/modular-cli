import type { ConsentPreview } from "@modular-cli/module-api";

export interface ConsentViewState {
  readonly cursor: number;
  readonly selectedEnv: ReadonlySet<string>;
  /** Executables the user agrees to let the addon start. */
  readonly selectedSpawn: ReadonlySet<string>;
  readonly decision: "pending" | "accepted" | "cancelled";
}

export type ConsentAction =
  /** `count` is the number of rows: variables first, then executables. */
  | { readonly type: "move"; readonly delta: -1 | 1; readonly count: number }
  | { readonly type: "toggle"; readonly envName: string }
  | { readonly type: "toggleSpawn"; readonly name: string }
  | { readonly type: "confirm" }
  | { readonly type: "cancel" };

export const createConsentState = (preview: ConsentPreview): ConsentViewState => ({
  cursor: 0,
  selectedEnv: new Set(preview.existingGrant),
  selectedSpawn: new Set(preview.existingSpawnGrant),
  decision: "pending",
});

export const reduceConsentState = (
  state: ConsentViewState,
  action: ConsentAction,
): ConsentViewState => {
  if (state.decision !== "pending") return state;
  switch (action.type) {
    case "move": {
      if (action.count <= 0) return state;
      const next = (state.cursor + action.delta + action.count) % action.count;
      return { ...state, cursor: next };
    }
    case "toggle": {
      const next = new Set(state.selectedEnv);
      if (next.has(action.envName)) next.delete(action.envName);
      else next.add(action.envName);
      return { ...state, selectedEnv: next };
    }
    case "toggleSpawn": {
      const next = new Set(state.selectedSpawn);
      if (next.has(action.name)) next.delete(action.name);
      else next.add(action.name);
      return { ...state, selectedSpawn: next };
    }
    case "confirm":
      return { ...state, decision: "accepted" };
    case "cancel":
      return { ...state, decision: "cancelled" };
  }
};
