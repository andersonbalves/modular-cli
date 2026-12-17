import { ok, err, cliError } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { getCliSetting, parseCliSettingValue, setCliSettingFlow } from "./set-setting.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const yaml = vi.hoisted(() => ({ writeYamlSetting: vi.fn() }));
vi.mock("../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../adapters/outbound/filesystem/yaml-editor.js", () => yaml);

const release = vi.fn(async () => undefined);
const deps = { home: fakeHome().home, now: () => "t", lockMetadata: () => ({}) as never };

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release }));
  yaml.writeYamlSetting.mockResolvedValue(ok(undefined));
});

describe("REQ-CFG-01..03 CLI settings", () => {
  const settings = { theme: "light", telemetryEnabled: false, showFarewell: true };

  test("reads canonical and short keys", () => {
    expect(getCliSetting(settings, "theme")._unsafeUnwrap()).toBe("light");
    expect(getCliSetting(settings, "cli.telemetry.enabled")._unsafeUnwrap()).toBe(false);
    expect(getCliSetting(settings, "showFarewell")._unsafeUnwrap()).toBe(true);
    expect(getCliSetting(settings, "x")._unsafeUnwrapErr().code).toBe("UNKNOWN_SETTING");
  });

  test("parses theme text and booleans", () => {
    expect(parseCliSettingValue("cli.theme", " a ")._unsafeUnwrap()).toBe("a");
    expect(parseCliSettingValue("cli.showFarewell", "false")._unsafeUnwrap()).toBe(false);
    expect(parseCliSettingValue("cli.theme", "  ").isErr()).toBe(true);
    expect(parseCliSettingValue("cli.showFarewell", "yes").isErr()).toBe(true);
  });

  test("writes the YAML path under the config lock", async () => {
    expect((await setCliSettingFlow(deps, "telemetryEnabled", "true")).isOk()).toBe(true);
    expect(locks.takeResourceLocks.mock.calls[0]?.[1]).toEqual(["config"]);
    expect(yaml.writeYamlSetting).toHaveBeenCalledWith(
      fakePaths.configFile,
      ["cli", "telemetry", "enabled"],
      true,
    );
    expect(release).toHaveBeenCalledOnce();
  });

  test.each([
    ["allowAddonInstall", "VALIDATION"],
    ["nope", "NOT_FOUND"],
  ])("rejects %s as %s without locking", async (key, category) => {
    const result = await setCliSettingFlow(deps, key, true);
    expect(result._unsafeUnwrapErr()).toMatchObject({ category, code: "UNKNOWN_SETTING" });
    expect(locks.takeResourceLocks).not.toHaveBeenCalled();
  });

  test("rejects a bad value and a busy lock without writing", async () => {
    expect((await setCliSettingFlow(deps, "theme", "")).isErr()).toBe(true);
    locks.takeResourceLocks.mockResolvedValue(err(cliError.conflict("BUSY", "x")));
    expect((await setCliSettingFlow(deps, "theme", "a")).isErr()).toBe(true);
    expect(yaml.writeYamlSetting).not.toHaveBeenCalled();
  });
});
