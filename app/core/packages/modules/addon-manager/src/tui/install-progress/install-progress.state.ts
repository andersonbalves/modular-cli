import type { InstalledAddonView, PreparedOperation } from "@modular-cli/module-api";
import type { CliError } from "@modular-cli/sdk";

export type InstallProgressState =
  | { readonly phase: "preparing"; readonly spec: string }
  | { readonly phase: "consent"; readonly prepared: PreparedOperation }
  | { readonly phase: "committing"; readonly prepared: PreparedOperation }
  | { readonly phase: "done"; readonly installed: readonly InstalledAddonView[] }
  | { readonly phase: "cancelled" }
  | { readonly phase: "error"; readonly error: CliError };

export type InstallProgressAction =
  | { readonly type: "prepared"; readonly prepared: PreparedOperation }
  | { readonly type: "commit_started"; readonly prepared: PreparedOperation }
  | { readonly type: "committed"; readonly installed: readonly InstalledAddonView[] }
  | { readonly type: "cancelled" }
  | { readonly type: "failed"; readonly error: CliError };

export const createInstallProgressState = (spec: string): InstallProgressState => ({
  phase: "preparing",
  spec,
});

export const reduceInstallProgressState = (
  state: InstallProgressState,
  action: InstallProgressAction,
): InstallProgressState => {
  switch (action.type) {
    case "prepared":
      if (state.phase !== "preparing") return state;
      return action.prepared.previews.some((p) => p.requiresConsent)
        ? { phase: "consent", prepared: action.prepared }
        : { phase: "committing", prepared: action.prepared };
    case "commit_started":
      return { phase: "committing", prepared: action.prepared };
    case "committed":
      return { phase: "done", installed: action.installed };
    case "cancelled":
      return state.phase === "committing" || state.phase === "done"
        ? state
        : { phase: "cancelled" };
    case "failed":
      return { phase: "error", error: action.error };
  }
};
