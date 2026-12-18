import { ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { setAddonSettingFlow } from "./set-addon-setting.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const files = vi.hoisted(() => ({
  writeYamlSetting: vi.fn(),
  writeSecrets: vi.fn(),
  readSecretsText: vi.fn(),
}));
vi.mock("../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../adapters/outbound/filesystem/yaml-editor.js", () => files);
vi.mock("../../adapters/outbound/filesystem/secrets-writer.js", () => files);
vi.mock("../../adapters/outbound/filesystem/journal-store.js", () => files);

const deps = {
  home: fakeHome().home,
  now: () => "t",
  lockMetadata: () => ({}) as never,
  sources: [
    {
      addonId: "a",
      manifest: {
        configFields: [
          { key: "name", type: "string" },
          { key: "limit", type: "number" },
          { key: "on", type: "boolean" },
          { key: "token", type: "string", secret: true },
        ],
      },
    },
  ] as never,
};

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release: async () => undefined }));
  files.writeYamlSetting.mockResolvedValue(ok(undefined));
});

describe("REQ-CFG-04 addon settings", () => {
  test.each([
    ["name", 5, "5"],
    ["limit", "2.5", 2.5],
    ["on", "false", false],
  ])("coerces %s from %o", async (key, raw, value) => {
    expect((await setAddonSettingFlow(deps, "a", key, raw))._unsafeUnwrap()).toEqual({
      secret: false,
    });
    expect(files.writeYamlSetting).toHaveBeenCalledWith(fakePaths.configFile, ["a", key], value);
  });

  test("keeps secrets out of config.yaml, merging with the stored ones", async () => {
    files.readSecretsText.mockResolvedValue(JSON.stringify({ a: { old: "1" }, b: { k: "2" } }));
    expect((await setAddonSettingFlow(deps, "a", "token", "s"))._unsafeUnwrap()).toEqual({
      secret: true,
    });
    expect(locks.takeResourceLocks.mock.calls[0]?.[1]).toEqual(["config", "secrets"]);
    expect(files.writeSecrets.mock.calls[0]?.[1]).toMatchObject({ a: { token: "s" } });
    expect(files.writeYamlSetting).not.toHaveBeenCalled();
  });

  test.each([
    ["b", "name", "x", "ADDON_NOT_FOUND"],
    ["a", "nope", "x", "UNKNOWN_SETTING"],
    ["a", "limit", "  ", "INVALID_SETTING_VALUE"],
    ["a", "on", "yes", "INVALID_SETTING_VALUE"],
  ])("%s.%s = %o fails with %s", async (addon, key, value, code) => {
    expect((await setAddonSettingFlow(deps, addon, key, value))._unsafeUnwrapErr().code).toBe(code);
    expect(locks.takeResourceLocks).not.toHaveBeenCalled();
  });
});
