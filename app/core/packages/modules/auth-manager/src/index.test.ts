import { describe, expect, test } from "vitest";
import * as handlers from "./adapters/inbound/auth-manager.handlers.js";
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

  test.each([
    ["login", handlers.loginHandler],
    ["logout", handlers.logoutHandler],
    ["auth status", handlers.statusHandler],
  ])("wires %s to its handler", async (path, handler) => {
    const command = manifest.commands.find((c) => c.path.join(" ") === path);
    expect(await command?.loadHeadless()).toBe(handler);
  });
});
