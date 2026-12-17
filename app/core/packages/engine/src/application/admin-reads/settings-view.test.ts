import { okAsync } from "@modular-cli/sdk";
import { MASKED_SECRET } from "@modular-cli/module-api";
import { describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../test/support/fake-home.js";
import { createSettingsAdmin, type SettingsSnapshot } from "./settings-view.js";

const flows = vi.hoisted(() => ({
  setCliSettingFlow: vi.fn(),
  setAddonSettingFlow: vi.fn(),
  resetConfigFlow: vi.fn(),
}));
vi.mock("../config/set-setting.flow.js", () => flows);
vi.mock("../config/set-addon-setting.flow.js", () => flows);
vi.mock("../config/reset.flow.js", () => flows);

const snapshot: SettingsSnapshot = {
  configPath: "/c.yaml",
  settings: { theme: "dark", telemetryEnabled: true, showFarewell: false },
  addonSections: { a: { limit: 2, nested: {} } },
  secrets: { a: { token: "s" } },
  sources: [
    {
      addonId: "a",
      manifest: {
        configFields: [
          { key: "limit" },
          { key: "nested" },
          { key: "token", secret: true },
          { key: "other", secret: true },
        ],
      },
    },
  ] as never,
};

describe("REQ-MOD-04/05 settings administration", () => {
  test("reads settings and masks secrets", () => {
    const admin = createSettingsAdmin(snapshot);
    expect(admin.configPath).toBe("/c.yaml");
    expect(admin.cli()).toEqual(snapshot.settings);
    expect(admin.cliWithSources()).toHaveLength(3);
    expect(admin.addonSections()).toBe(snapshot.addonSections);
    expect(admin.addonView("a")._unsafeUnwrap().entries).toEqual([
      { key: "limit", secret: false, value: 2 },
      { key: "nested", secret: false, value: undefined },
      { key: "token", secret: true, value: MASKED_SECRET },
      { key: "other", secret: true, value: undefined },
    ]);
    expect(admin.addonView("b")._unsafeUnwrapErr().code).toBe("ADDON_NOT_FOUND");
  });

  test("without a home every write is unavailable", async () => {
    const admin = createSettingsAdmin(snapshot);
    for (const write of [
      admin.setCliSetting("cli.theme", "light"),
      admin.setAddonSetting("a", "limit", 1),
      admin.resetCliSettings(),
    ]) {
      expect((await write)._unsafeUnwrapErr().code).toBe("WRITE_RUNTIME_UNAVAILABLE");
    }
  });

  test("with a home writes go to their flows", async () => {
    for (const flow of Object.values(flows)) flow.mockReturnValue(okAsync(undefined));
    const admin = createSettingsAdmin({ ...snapshot, home: fakeHome().home });
    await admin.setCliSetting("cli.theme", "light");
    await admin.setAddonSetting("a", "limit", 1);
    await admin.resetCliSettings();
    expect(flows.setCliSettingFlow.mock.calls[0]?.slice(1)).toEqual(["cli.theme", "light"]);
    expect(flows.setAddonSettingFlow.mock.calls[0]?.slice(1)).toEqual(["a", "limit", 1]);
    expect(flows.resetConfigFlow.mock.calls[0]?.[1]).toEqual({ confirmed: false });
  });
});
