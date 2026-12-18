import { describe, expect, test } from "vitest";
import { createConfigFake } from "./config-fake.js";

const config = createConfigFake({
  env: { ALLOWED: "a", DENIED: "d" },
  grantedEnv: ["ALLOWED"],
  cwd: "/work",
  cliSettings: { theme: "dark", telemetryEnabled: false },
  addonSettings: { limit: 2 },
});

describe("REQ-PORT-02 config fake", () => {
  test("reads only granted environment names", () => {
    expect(config.getEnv("ALLOWED")).toBe("a");
    expect(config.getEnv("DENIED")).toBeUndefined();
  });

  test("returns the configured cwd and settings, copying the CLI ones", () => {
    expect(config.getCwd()).toBe("/work");
    expect(config.getAddonSettings()).toEqual({ limit: 2 });
    expect(config.getCliSettings()).toEqual({ theme: "dark", telemetryEnabled: false });
    expect(config.getCliSettings()).not.toBe(config.getCliSettings());
  });
});
