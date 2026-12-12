import { describe, expect, test } from "vitest";
import { createInitWizardState, reduceInitWizardState } from "./init-addon.state.js";

describe("REQ-SCAF-02 init-addon wizard reducer", () => {
  test("steps through all fields, updates each value, clamps back/next and finishes", () => {
    let state = createInitWizardState();
    expect(state.step).toBe("id");
    // back at first step is no-op
    expect(reduceInitWizardState(state, { type: "back" }).step).toBe("id");

    state = reduceInitWizardState(state, { type: "set_field", value: "bar" });
    expect(state.id).toBe("bar");

    state = reduceInitWizardState(state, { type: "next" });
    expect(state.step).toBe("package");
    state = reduceInitWizardState(state, { type: "set_field", value: "@acme/bar" });
    expect(state.packageName).toBe("@acme/bar");

    state = reduceInitWizardState(state, { type: "next" });
    expect(state.step).toBe("description");
    state = reduceInitWizardState(state, { type: "set_field", value: "Bar addon" });
    expect(state.description).toBe("Bar addon");

    state = reduceInitWizardState(state, { type: "next" });
    expect(state.step).toBe("prefix");
    state = reduceInitWizardState(state, { type: "set_field", value: "barcmd" });
    expect(state.commandPrefix).toBe("barcmd");

    state = reduceInitWizardState(state, { type: "next" });
    expect(state.step).toBe("confirm");
    // set_field and next at confirm are no-ops
    expect(reduceInitWizardState(state, { type: "set_field", value: "x" })).toEqual(state);
    expect(reduceInitWizardState(state, { type: "next" }).step).toBe("confirm");

    state = reduceInitWizardState(state, { type: "back" });
    expect(state.step).toBe("prefix");

    state = reduceInitWizardState(state, { type: "finish" });
    expect(state.step).toBe("done");
  });
});
