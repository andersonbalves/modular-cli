import { describe, expect, test } from "vitest";
import { defineAddon, type AddonManifest } from "./manifest.js";

describe("REQ-ADDON-01 manifest definition", () => {
  test("defineAddon returns the same data", () => {
    const manifest: AddonManifest = {
      id: "skills",
      name: "Skills",
      version: "1.0.0",
      apiVersion: 1,
      description: "d",
      commands: [],
    };
    expect(defineAddon(manifest)).toBe(manifest);
  });
});
