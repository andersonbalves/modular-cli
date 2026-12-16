import {
  MASKED_SECRET,
  type AddonAdminPort,
  type ModuleContext,
  type PolicyView,
  type ScaffoldPort,
  type SettingsAdminPort,
} from "@modular-cli/module-api";
import { ok, okAsync } from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import manifest from "../../index.js";

const makeFakeModuleContext = () => {
  const context = createTestContext({ addonId: "config-manager" });
  const settings: SettingsAdminPort = {
    configPath: "/tmp/home/config.yaml",
    cli: () => ({ theme: "dark", telemetryEnabled: true, showFarewell: true }),
    cliWithSources: () => [
      { key: "cli.theme", value: "dark", source: "default" },
      { key: "cli.telemetry.enabled", value: true, source: "file" },
      { key: "cli.showFarewell", value: true, source: "default" },
    ],
    addonSections: () => ({}),
    addonView: (addonId) =>
      ok({
        addonId,
        entries: [
          { key: "baseUrl", secret: false, value: "https://api.devin.ai" },
          { key: "token", secret: true, value: MASKED_SECRET },
        ],
      }),
    setCliSetting: vi.fn(() => okAsync(undefined)),
    setAddonSetting: vi.fn((_addonId, key) => okAsync({ secret: key === "token" })),
    resetCliSettings: vi.fn(() => okAsync({ backupPath: "/tmp/home/config.yaml.bak.1" })),
  };

  const mod: ModuleContext = {
    ...context,
    moduleId: "config-manager",
    session: {} as ModuleContext["session"],
    installation: {} as ModuleContext["installation"],
    addons: {} as AddonAdminPort,
    settings,
    policy: {} as PolicyView,
    scaffold: {} as ScaffoldPort,
  };
  return { mod, settings };
};

const cmd = (path: readonly string[]) =>
  manifest.commands.find(
    (c) => c.path.length === path.length && c.path.every((s, i) => s === path[i]),
  )!;

describe("REQ-CFG-01..05 config-manager handlers", () => {
  test("config show, get, set, addon and reset delegate to SettingsAdminPort", async () => {
    const { mod, settings } = makeFakeModuleContext();

    const shown = (
      await runCommand(cmd(["config", "show"]), mod, { args: {}, options: {} })
    )._unsafeUnwrap();
    expect(shown.table).toBeDefined();
    expect(shown.message).toContain("/tmp/home/config.yaml");

    const got = (
      await runCommand(cmd(["config", "get"]), mod, { args: { key: "cli.theme" }, options: {} })
    )._unsafeUnwrap();
    expect(got.message).toBe("dark");

    const unknown = await runCommand(cmd(["config", "get"]), mod, {
      args: { key: "cli.missing" },
      options: {},
    });
    expect(unknown._unsafeUnwrapErr().code).toBe("UNKNOWN_SETTING");

    (
      await runCommand(cmd(["config", "set"]), mod, {
        args: { key: "cli.theme", value: "light" },
        options: {},
      })
    )._unsafeUnwrap();
    expect(settings.setCliSetting).toHaveBeenCalledWith("cli.theme", "light");

    const addonViewed = (
      await runCommand(cmd(["config", "addon"]), mod, { args: { id: "devin" }, options: {} })
    )._unsafeUnwrap();
    expect(addonViewed.table?.rows[1]?.["value"]).toBe(MASKED_SECRET);

    const secretSet = (
      await runCommand(cmd(["config", "addon"]), mod, {
        args: { id: "devin", action: "set", key: "token", value: "xyz" },
        options: {},
      })
    )._unsafeUnwrap();
    expect(secretSet.message).toContain(MASKED_SECRET);
    expect(secretSet.message).not.toContain("xyz");

    const reset = (
      await runCommand(cmd(["config", "reset"]), mod, { args: {}, options: { yes: true } })
    )._unsafeUnwrap();
    expect(reset.message).toContain("config.yaml.bak.1");
    expect(settings.resetCliSettings).toHaveBeenCalledWith({ confirmed: true });
  });
});
