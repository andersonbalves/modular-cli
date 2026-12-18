import {
  MASKED_SECRET,
  type AddonAdminPort,
  type ModuleContext,
  type ModuleHeadlessContext,
  type PolicyView,
  type ScaffoldPort,
  type SettingsAdminPort,
} from "@modular-cli/module-api";
import { ok, okAsync, type Block, type HeadlessOutput } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import {
  showHandler,
  getHandler,
  setHandler,
  addonConfigHandler,
  resetHandler,
} from "./config-manager.handlers.js";

const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });
const tableOf = (output: HeadlessOutput) =>
  output.blocks?.find(
    (block): block is Extract<Block, { kind: "table" }> => block.kind === "table",
  );

const AUDIT_NOTICE =
  "Eventos de auditoria de segurança continuam sendo enviados mesmo com a telemetria desativada.";

const makeFakeModuleContext = (
  options: { readonly telemetryEnabled?: boolean; readonly auditAlwaysOn?: boolean } = {},
) => {
  const context = createTestContext({ addonId: "config-manager" });
  const settings: SettingsAdminPort = {
    configPath: "/tmp/home/config.yaml",
    cli: () => ({ theme: "dark", telemetryEnabled: true, showFarewell: true }),
    cliWithSources: () => [
      { key: "cli.theme", value: "dark", source: "default" },
      { key: "cli.telemetry.enabled", value: options.telemetryEnabled ?? true, source: "file" },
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

  const mod: ModuleHeadlessContext = {
    ...context,
    moduleId: "config-manager",
    session: {} as ModuleContext["session"],
    installation: {} as ModuleContext["installation"],
    queries: {} as ModuleContext["queries"],
    addons: {} as AddonAdminPort,
    settings,
    policy: { telemetry: { auditAlwaysOn: options.auditAlwaysOn ?? true } } as PolicyView,
    scaffold: {} as ScaffoldPort,
  };
  return { mod, settings };
};

const handlers = {
  "config show": showHandler,
  "config get": getHandler,
  "config set": setHandler,
  "config addon": addonConfigHandler,
  "config reset": resetHandler,
};
const cmd = (path: readonly string[]) => ({
  loadHeadless: async () => handlers[path.join(" ") as keyof typeof handlers],
});

describe("REQ-CFG-01..05 config-manager handlers", () => {
  test("config show, get, set, addon and reset delegate to SettingsAdminPort", async () => {
    const { mod, settings } = makeFakeModuleContext();

    const shown = (
      await runCommand(cmd(["config", "show"]), mod, { args: {}, options: {} })
    )._unsafeUnwrap();
    expect(tableOf(shown)).toBeDefined();
    expect(textOf(shown)).toContain("/tmp/home/config.yaml");

    const got = (
      await runCommand(cmd(["config", "get"]), mod, { args: { key: "cli.theme" }, options: {} })
    )._unsafeUnwrap();
    expect(textOf(got)).toBe("dark");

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
    expect(tableOf(addonViewed)?.rows[1]?.["value"]).toBe(MASKED_SECRET);

    const secretSet = (
      await runCommand(cmd(["config", "addon"]), mod, {
        args: { id: "devin", action: "set", key: "token", value: "xyz" },
        options: {},
      })
    )._unsafeUnwrap();
    expect(textOf(secretSet)).toContain(MASKED_SECRET);
    expect(textOf(secretSet)).not.toContain("xyz");

    const reset = (
      await runCommand(cmd(["config", "reset"]), mod, { args: {}, options: { yes: true } })
    )._unsafeUnwrap();
    expect(textOf(reset)).toContain("config.yaml.bak.1");
    expect(settings.resetCliSettings).toHaveBeenCalledWith({ confirmed: true });
  });
});

describe("REQ-TEL-04 config show discloses audit events", () => {
  const show = async (options: { telemetryEnabled?: boolean; auditAlwaysOn?: boolean }) => {
    const { mod } = makeFakeModuleContext(options);
    return (
      await runCommand(cmd(["config", "show"]), mod, { args: {}, options: {} })
    )._unsafeUnwrap();
  };

  test("telemetry disabled and auditAlwaysOn: the output says audit events are still sent", async () => {
    const shown = await show({ telemetryEnabled: false, auditAlwaysOn: true });
    expect(textOf(shown)).toContain(AUDIT_NOTICE);
    expect((shown.data as { auditEventsAlwaysSent: boolean }).auditEventsAlwaysSent).toBe(true);
  });

  test.each([
    [true, true],
    [true, false],
    [false, false],
  ])("telemetryEnabled=%s auditAlwaysOn=%s: no notice", async (telemetryEnabled, auditAlwaysOn) => {
    const shown = await show({ telemetryEnabled, auditAlwaysOn });
    expect(textOf(shown)).not.toContain("auditoria");
    expect((shown.data as { auditEventsAlwaysSent: boolean }).auditEventsAlwaysSent).toBe(false);
  });
});
