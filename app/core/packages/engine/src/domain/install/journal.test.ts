import { describe, expect, test } from "vitest";
import { applyJournal, resolveJournal } from "./journal.js";

describe("REQ-INST-08 journal resolution", () => {
  test("completes when the pointer already switched", () => {
    expect(resolveJournal(2, 2, "staged")).toEqual({ action: "complete", generation: 2 });
  });

  test("otherwise discards, removing only staged targets", () => {
    expect(resolveJournal(1, 2, "staged")).toEqual({
      action: "discard",
      generation: 2,
      removeTarget: true,
    });
    expect(resolveJournal(2, 1, "rollback")).toEqual({
      action: "discard",
      generation: 1,
      removeTarget: false,
    });
  });

  test("applies desired state and removes secrets without mutating them", () => {
    const secrets = { a: 1, b: 2 };
    const applied = applyJournal({ state: "s", cache: "c", removeSecrets: ["a"] }, secrets);
    expect(applied).toEqual({ state: "s", cache: "c", secrets: { b: 2 } });
    expect(secrets).toEqual({ a: 1, b: 2 });
  });
});
