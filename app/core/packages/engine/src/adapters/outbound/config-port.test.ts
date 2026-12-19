import { describe, expect, test } from "vitest";
import { createConfigPort } from "./config-port.js";

const make = (env: string[], denied: string[] = []) =>
  createConfigPort({
    env: { TOKEN: "t", OTHER: "o" },
    cwd: "/work",
    permissions: { auth: false, env, spawn: [] },
    cliSettings: { theme: "dark", telemetryEnabled: true },
    addonSettings: { limit: 3, token: "secret-t" },
    onEnvDenied: (name) => denied.push(name),
  });

describe("REQ-EXEC-01/02 ConfigPort", () => {
  test("returns only the allowlisted environment variables and reports the denied ones", () => {
    const denied: string[] = [];
    const config = make(["TOKEN"], denied);
    expect(config.getEnv("TOKEN")).toBe("t");
    expect(config.getEnv("OTHER")).toBeUndefined();
    expect(config.getEnv("OTHER")).toBeUndefined();
    expect(denied).toEqual(["OTHER", "OTHER"]);
  });

  test("an allowed variable that is unset is undefined and not a denial", () => {
    const denied: string[] = [];
    expect(make(["MISSING"], denied).getEnv("MISSING")).toBeUndefined();
    expect(denied).toEqual([]);
  });

  test("exposes cwd, public settings and the addon's own settings", () => {
    const config = make([]);
    expect(config.getCwd()).toBe("/work");
    expect(config.getCliSettings()).toEqual({ theme: "dark", telemetryEnabled: true });
    expect(config.getAddonSettings<{ limit: number }>().limit).toBe(3);
    expect(config.getAddonSettings()).toEqual({ limit: 3, token: "secret-t" });
  });
});
