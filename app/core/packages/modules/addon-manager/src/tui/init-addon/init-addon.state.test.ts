import { describe, expect, test } from "vitest";
import { createInitWizardState, reduceInitWizardState } from "./init-addon.state.js";

describe("REQ-SCAF-02 init-addon wizard reducer", () => {
  test("steps through fields, updates values and finishes", () => {
    let state = createInitWizardState({ id: "foo" });
    expect(state.step).toBe("id");
    state = reduceInitWizardState(state, { type: "set_field", value: "bar" });
    expect(state.id).toBe("bar");
    state = reduceInitWizardState(state, { type: "next" });
    expect(state.step).toBe("package");
    state = reduceInitWizardState(state, { type: "back" });
    expect(state.step).toBe("id");
    state = reduceInitWizardState(state, { type: "finish" });
    expect(state.step).toBe("done");
  });
});
