import { describe, expect, test } from "vitest";
import manifest from "./index.js";

describe("auth-manager manifest", () => {
  test("declares the session commands, each with its handler", async () => {
    expect(manifest.commands.map((command) => command.path.join(" "))).toEqual([
      "login",
      "logout",
      "auth status",
    ]);
    for (const command of manifest.commands) {
      expect((await command.loadHeadless()).execute).toBeTypeOf("function");
    }
  });
});
