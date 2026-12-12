import type { ConsentPreview } from "@modular-cli/module-api";

export interface ConsentViewState {
  readonly cursor: number;
  readonly selectedEnv: ReadonlySet<string>;
  readonly decision: "pending" | "accepted" | "cancelled";
}

export type ConsentAction =
  | { readonly type: "move"; readonly delta: -1 | 1; readonly envCount: number }
  | { readonly type: "toggle"; readonly envName: string }
  | { readonly type: "confirm" }
  | { readonly type: "cancel" };

export const createConsentState = (preview: ConsentPreview): ConsentViewState => ({
  cursor: 0,
  selectedEnv: new Set(preview.existingGrant),
  decision: "pending",
});

export const reduceConsentState = (
  state: ConsentViewState,
  action: ConsentAction,
): ConsentViewState => {
  if (state.decision !== "pending") return state;
  switch (action.type) {
    case "move": {
      if (action.envCount <= 0) return state;
      const next = (state.cursor + action.delta + action.envCount) % action.envCount;
      return { ...state, cursor: next };
    }
    case "toggle": {
      const next = new Set(state.selectedEnv);
      if (next.has(action.envName)) next.delete(action.envName);
      else next.add(action.envName);
      return { ...state, selectedEnv: next };
    }
    case "confirm":
      return { ...state, decision: "accepted" };
    case "cancel":
      return { ...state, decision: "cancelled" };
  }
};
