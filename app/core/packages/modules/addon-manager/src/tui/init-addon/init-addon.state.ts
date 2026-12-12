export interface InitWizardState {
  readonly step: "id" | "package" | "description" | "prefix" | "confirm" | "done";
  readonly id: string;
  readonly packageName: string;
  readonly description: string;
  readonly commandPrefix: string;
}

export type InitWizardAction =
  | { readonly type: "set_field"; readonly value: string }
  | { readonly type: "next" }
  | { readonly type: "back" }
  | { readonly type: "finish" };

const STEPS: readonly InitWizardState["step"][] = [
  "id",
  "package",
  "description",
  "prefix",
  "confirm",
];

export const createInitWizardState = (defaults: Partial<InitWizardState> = {}): InitWizardState => {
  const id = defaults.id ?? "meu-addon";
  return {
    step: "id",
    id,
    packageName: defaults.packageName ?? `@modular-cli/addon-${id}`,
    description: defaults.description ?? `Addon ${id}`,
    commandPrefix: defaults.commandPrefix ?? id,
  };
};

export const reduceInitWizardState = (
  state: InitWizardState,
  action: InitWizardAction,
): InitWizardState => {
  switch (action.type) {
    case "set_field": {
      if (state.step === "id") return { ...state, id: action.value };
      if (state.step === "package") return { ...state, packageName: action.value };
      if (state.step === "description") return { ...state, description: action.value };
      if (state.step === "prefix") return { ...state, commandPrefix: action.value };
      return state;
    }
    case "next": {
      const idx = STEPS.indexOf(state.step);
      if (idx < 0 || idx >= STEPS.length - 1) return state;
      return { ...state, step: STEPS[idx + 1]! };
    }
    case "back": {
      const idx = STEPS.indexOf(state.step);
      if (idx <= 0) return state;
      return { ...state, step: STEPS[idx - 1]! };
    }
    case "finish":
      return { ...state, step: "done" };
  }
};
