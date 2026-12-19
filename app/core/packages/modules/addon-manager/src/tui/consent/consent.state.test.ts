import type { ConsentPreview } from "@modular-cli/module-api";
import { describe, expect, test } from "vitest";
import { createConsentState, reduceConsentState } from "./consent.state.js";

const preview: ConsentPreview = {
  packageName: "@community/demo",
  version: "1.0.0",
  trustTier: "community",
  origin: "registry",
  declared: { env: ["A", "B"] },
  effective: { auth: false, env: [], spawn: [] },
  ceiling: { auth: false, env: ["*"], spawn: [] },
  existingGrant: ["A"],
  existingSpawnGrant: [],
  requiresConsent: true,
};

describe("consent.state reducer", () => {
  test("moves cursor, toggles env vars, confirms/cancels and ignores actions after decided", () => {
    let state = createConsentState(preview);
    expect(state.selectedEnv.has("A")).toBe(true);

    state = reduceConsentState(state, { type: "move", delta: 1, count: 2 });
    expect(state.cursor).toBe(1);
    state = reduceConsentState(state, { type: "move", delta: -1, count: 0 });
    expect(state.cursor).toBe(1);

    state = reduceConsentState(state, { type: "toggle", envName: "B" });
    expect(state.selectedEnv.has("B")).toBe(true);
    state = reduceConsentState(state, { type: "toggle", envName: "B" });
    expect(state.selectedEnv.has("B")).toBe(false);

    state = reduceConsentState(state, { type: "toggleSpawn", name: "devin" });
    expect(state.selectedSpawn.has("devin")).toBe(true);
    state = reduceConsentState(state, { type: "toggleSpawn", name: "devin" });
    expect(state.selectedSpawn.has("devin")).toBe(false);

    const confirmed = reduceConsentState(state, { type: "confirm" });
    expect(confirmed.decision).toBe("accepted");
    expect(reduceConsentState(confirmed, { type: "cancel" }).decision).toBe("accepted");

    const cancelled = reduceConsentState(state, { type: "cancel" });
    expect(cancelled.decision).toBe("cancelled");
  });
});
