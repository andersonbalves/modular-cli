import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import type { CommandSource } from "../../domain/discovery/source.js";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { decodeConfig } from "../../domain/home/decode-config.js";
import { decodeSecrets } from "../../domain/home/decode-secrets.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import { resetConfigFlow } from "./reset.flow.js";
import { setAddonSettingFlow } from "./set-addon-setting.flow.js";
import {
  getCliSetting,
  setCliSettingFlow,
  showCliSettings,
  type ConfigFlowDeps,
} from "./set-setting.flow.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-cfg-"));
  directories.push(root);
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  return createFsCliHome(paths, { now: () => 1_700_000_000_000 });
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const devinSource: CommandSource = {
  kind: "installed",
  addonId: "devin",
  packageName: "@modular-cli/addon-devin",
  version: "1.0.0",
  origin: "registry",
  trustTier: "official",
  enabled: true,
  declared: { auth: true },
  effective: { auth: true, env: [], spawn: [] },
  aboveCeiling: [],
  cache: { status: "valid" },
  manifest: {
    id: "devin",
    apiVersion: 1,
    description: "Devin",
    commands: [],
    permissions: { auth: true },
    configFields: [
      { key: "baseUrl", description: "API URL", type: "string" },
      { key: "token", description: "API Token", type: "string", secret: true },
      { key: "timeout", description: "Timeout ms", type: "number" },
    ],
  },
};

const makeDeps = (home: ReturnType<typeof createFsCliHome>): ConfigFlowDeps => ({
  home,
  now: () => "2026-01-01T12:00:00.000Z",
  lockMetadata: (command) => ({
    pid: process.pid,
    hostname: "host",
    startedAt: "2026-01-01T12:00:00.000Z",
    command,
  }),
});

describe("REQ-CFG-01..05 config flows", () => {
  test("show marks file vs default sources and get rejects unknown keys", () => {
    const raw = "cli:\n  theme: light\n";
    const decoded = decodeConfig(raw, "config.yaml");
    const rows = showCliSettings(decoded.settings, raw);
    expect(rows).toEqual([
      { key: "cli.theme", value: "light", source: "file" },
      { key: "cli.telemetry.enabled", value: true, source: "default" },
      { key: "cli.showFarewell", value: true, source: "default" },
    ]);

    expect(getCliSetting(decoded.settings, "cli.theme")._unsafeUnwrap()).toBe("light");
    const unknown = getCliSetting(decoded.settings, "cli.nope")._unsafeUnwrapErr();
    expect(unknown.code).toBe("UNKNOWN_SETTING");
    expect(unknown.category).toBe("NOT_FOUND");
  });

  test("set updates valid keys preserving comments, rejects invalid values and rejects policy keys", async () => {
    const home = await makeTempHome();
    const deps = makeDeps(home);
    const original = "# user comment\ncli:\n  theme: dark\n";
    await writeFile(home.paths.configFile, original, "utf8");

    (await setCliSettingFlow(deps, "cli.theme", "light"))._unsafeUnwrap();
    const saved = await readFile(home.paths.configFile, "utf8");
    expect(saved).toContain("# user comment");
    expect(saved).toContain("theme: light");

    const invalid = (
      await setCliSettingFlow(deps, "cli.telemetry.enabled", "maybe")
    )._unsafeUnwrapErr();
    expect(invalid.code).toBe("INVALID_SETTING_VALUE");
    expect(await readFile(home.paths.configFile, "utf8")).toBe(saved);

    const policyErr = (
      await setCliSettingFlow(deps, "cli.trustedRegistries", "evil.example")
    )._unsafeUnwrapErr();
    expect(policyErr.code).toBe("UNKNOWN_SETTING");
    expect(policyErr.category).toBe("VALIDATION");
    expect(policyErr.hint).toContain("política");
    expect(await readFile(home.paths.configFile, "utf8")).toBe(saved);
  });

  test("addon set writes plain values to config.yaml, secrets to state/secrets.json (0600) and rejects undeclared keys", async () => {
    const home = await makeTempHome();
    const deps = { ...makeDeps(home), sources: [devinSource] };

    const plain = (
      await setAddonSettingFlow(deps, "devin", "baseUrl", "https://api.devin.ai")
    )._unsafeUnwrap();
    expect(plain.secret).toBe(false);
    const yamlBeforeSecret = await readFile(home.paths.configFile, "utf8");
    expect(yamlBeforeSecret).toContain("baseUrl: https://api.devin.ai");

    const secret = (
      await setAddonSettingFlow(deps, "devin", "token", "top-secret")
    )._unsafeUnwrap();
    expect(secret.secret).toBe(true);
    // config.yaml untouched by secret write
    expect(await readFile(home.paths.configFile, "utf8")).toBe(yamlBeforeSecret);
    const secrets = decodeSecrets(
      await readFile(home.paths.secretsFile, "utf8"),
      home.paths.secretsFile,
    ).secrets;
    expect(secrets["devin"]?.["token"]).toBe("top-secret");
    if (process.platform !== "win32") {
      expect((await stat(home.paths.secretsFile)).mode & 0o777).toBe(0o600);
    }

    const undeclared = (
      await setAddonSettingFlow(deps, "devin", "unknownKey", "x")
    )._unsafeUnwrapErr();
    expect(undeclared.code).toBe("UNKNOWN_SETTING");
    expect(undeclared.hint).toContain("baseUrl");
  });

  test("reset requires confirmation, moves config.yaml to backup and leaves state/ untouched", async () => {
    const home = await makeTempHome();
    const deps = makeDeps(home);
    await writeFile(home.paths.configFile, "cli:\n  theme: light\n", "utf8");
    await writeFile(home.paths.addonsStateFile, '{"schemaVersion":1,"addons":{}}', "utf8");

    const unconfirmed = (await resetConfigFlow(deps, { confirmed: false }))._unsafeUnwrapErr();
    expect(unconfirmed.code).toBe("CONFIRMATION_REQUIRED");
    expect(unconfirmed.hint).toContain("--yes");

    const res = (await resetConfigFlow(deps, { confirmed: true }))._unsafeUnwrap();
    expect(res.backupPath).toBeDefined();
    expect(await readFile(res.backupPath!, "utf8")).toContain("theme: light");
    await expect(access(home.paths.configFile)).rejects.toThrow();
    expect(await readFile(home.paths.addonsStateFile, "utf8")).toBe(
      '{"schemaVersion":1,"addons":{}}',
    );
  });
});
