import { describe, expect, it } from "vitest";
import manifest from "./index.js";

describe("self-manager manifest", () => {
  it("exposes all self-management commands", () => {
    expect(manifest.commands.map((command) => command.path.join(" "))).toEqual([
      "self doctor",
      "self commands",
      "self describe",
      "self update",
      "self rollback",
      "self status",
      "self uninstall",
    ]);
  });
});
