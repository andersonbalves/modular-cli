import { describe, expect, test } from "vitest";
import { askExitCode, initialAskState, submitName } from "./ask-view.state.js";

describe("ask view state", () => {
  test("REQ-HELLO-06 starts editing without a name and done with one", () => {
    expect(initialAskState(undefined)).toEqual({ status: "editing" });
    expect(initialAskState("Ana")).toMatchObject({ status: "done", greeting: "Olá, Ana!" });
  });

  test("REQ-HELLO-07 a rejected name keeps editing and sets the exit code", () => {
    const state = submitName(" ");
    expect(state).toMatchObject({ status: "editing", error: { code: "INVALID_NAME" } });
    expect(askExitCode(state)).toBe(2);
    expect(askExitCode(submitName("Ana"))).toBe(0);
  });
});
