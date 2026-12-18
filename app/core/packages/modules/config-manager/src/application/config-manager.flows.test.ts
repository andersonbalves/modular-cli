import { MASKED_SECRET, type ModuleContext } from "@modular-cli/module-api";
import { okAsync, type Block, type HeadlessOutput } from "@modular-cli/sdk";
import { renderBlocks } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import {
  AUDIT_EVENTS_NOTICE,
  runAddonConfigFlow,
  runGetFlow,
  runResetFlow,
  runSetFlow,
  runShowFlow,
} from "./config-manager.flows.js";

const setup = (telemetry: boolean) => {
  const settings = {
    configPath: "/c.yaml",
    cliWithSources: () => [{ key: "cli.telemetry.enabled", value: telemetry, source: "file" }],
    setCliSetting: vi.fn(() => okAsync(undefined)),
    setAddonSetting: vi.fn((_id: string, key: string) => okAsync({ secret: key === "token" })),
    addonView: vi.fn(() => ({
      isErr: () => false,
      value: { addonId: "a", entries: [{ key: "k", secret: false, value: undefined }] },
    })),
    resetCliSettings: vi.fn((): unknown => okAsync({ backupPath: "/b" })),
  };
  const context = {
    settings,
    policy: { telemetry: { auditAlwaysOn: true } },
  } as unknown as ModuleContext;
  return { context, settings };
};

const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });
const tableOf = (output: HeadlessOutput) =>
  output.blocks?.find(
    (block): block is Extract<Block, { kind: "table" }> => block.kind === "table",
  );

describe("REQ-CFG configuration flows", () => {
  test("REQ-TEL-04 warns about audit events only when telemetry is off", async () => {
    const off = (await runShowFlow(setup(false).context))._unsafeUnwrap();
    expect(textOf(off)).toContain(AUDIT_EVENTS_NOTICE);
    const on = (await runShowFlow(setup(true).context))._unsafeUnwrap();
    expect(textOf(on)).toContain("Arquivo de configuração: /c.yaml");
    expect(textOf(on)).not.toContain(AUDIT_EVENTS_NOTICE);
  });

  test("gets a setting with or without the cli prefix", async () => {
    const { context } = setup(true);
    expect(textOf((await runGetFlow(context, "telemetry.enabled"))._unsafeUnwrap())).toBe("true");
    expect((await runGetFlow(context, "nope"))._unsafeUnwrapErr().code).toBe("UNKNOWN_SETTING");
  });

  test("sets CLI and addon settings, masking secrets", async () => {
    const { context, settings } = setup(true);
    await runSetFlow(context, "cli.theme", "dark");
    expect(settings.setCliSetting).toHaveBeenCalledWith("cli.theme", "dark");
    const input = { addonId: "a", action: "set", key: "token", value: "s" };
    const saved = (await runAddonConfigFlow(context, input))._unsafeUnwrap();
    expect(saved.data).toMatchObject({ value: MASKED_SECRET, secret: true });
    const incomplete = await runAddonConfigFlow(context, { addonId: "a", action: "set" });
    expect(incomplete._unsafeUnwrapErr().code).toBe("INVALID_USAGE");
  });

  test("shows an addon's fields", async () => {
    const output = (
      await runAddonConfigFlow(setup(true).context, { addonId: "a" })
    )._unsafeUnwrap();
    expect(tableOf(output)?.rows).toEqual([{ key: "k", value: "(não definido)", secret: "não" }]);
  });

  test("reports where the reset backup went", async () => {
    const { context, settings } = setup(true);
    const output = (await runResetFlow(context, true))._unsafeUnwrap();
    expect(settings.resetCliSettings).toHaveBeenCalledWith({ confirmed: true });
    expect(output.data).toEqual({ reset: true, backupPath: "/b" });
    settings.resetCliSettings.mockReturnValue(okAsync({}));
    const unchanged = (await runResetFlow(context, true))._unsafeUnwrap();
    expect(unchanged.data).toEqual({ reset: true });
  });
});
