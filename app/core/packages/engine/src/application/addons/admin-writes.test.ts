import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import type { CommandSource } from "../../domain/discovery/source.js";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { decodeState } from "../../domain/home/decode-state.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import { writeAddonState } from "../../adapters/outbound/filesystem/state-writer.js";
import { setAddonEnabled, setAddonGrants, type AdminWritesDeps } from "./admin-writes.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-admin-"));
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

const communitySource: CommandSource = {
  kind: "installed",
  addonId: "comm",
  packageName: "@community/comm",
  version: "1.0.0",
  origin: "registry",
  trustTier: "community",
  enabled: true,
  declared: { env: ["TOKEN", "API_URL"] },
  effective: { auth: false, env: ["TOKEN"], spawn: [] },
  aboveCeiling: [],
  cache: { status: "valid" },
  manifest: {
    id: "comm",
    apiVersion: 1,
    description: "Community",
    commands: [],
    permissions: { env: ["TOKEN", "API_URL"] },
    configFields: [],
  },
};

const officialSource: CommandSource = {
  ...communitySource,
  addonId: "skills",
  packageName: "@acme/skills",
  trustTier: "official",
};

const makeDeps = (
  home: ReturnType<typeof createFsCliHome>,
  installedViews: readonly CommandSource[],
): AdminWritesDeps => ({
  home,
  policy: {
    ...testPolicy,
    communityCeiling: { auth: false, env: ["TOKEN", "API_URL"], spawn: [] },
  },
  installedViews,
  now: () => "2026-01-01T00:00:00.000Z",
  lockMetadata: (command) => ({
    pid: process.pid,
    hostname: "host",
    startedAt: "2026-01-01T00:00:00.000Z",
    command,
  }),
});

describe("REQ-ADM-02/03 admin-writes", () => {
  test("refuses to disable a module and rejects unknown packages", async () => {
    const home = await makeTempHome();
    const deps = makeDeps(home, [communitySource]);

    const modErr = (
      await setAddonEnabled(deps, "@modular-cli/addon-manager", false)
    )._unsafeUnwrapErr();
    expect(modErr.code).toBe("MODULE_CANNOT_BE_DISABLED");

    const unknownErr = (await setAddonEnabled(deps, "@community/nope", false))._unsafeUnwrapErr();
    expect(unknownErr.code).toBe("ADDON_NOT_INSTALLED");
  });

  test("disables an addon and is idempotent without rewriting state/addons.json", async () => {
    const home = await makeTempHome();
    const deps = makeDeps(home, [communitySource]);

    await writeAddonState(home.paths.addonsStateFile, {
      "@community/comm": {
        enabled: true,
        origin: "registry",
        selector: "^1.0.0",
        installedAt: "2026-01-01T00:00:00.000Z",
        grants: { env: ["TOKEN"], spawn: [] },
      },
    });

    (await setAddonEnabled(deps, "@community/comm", false))._unsafeUnwrap();
    const state = decodeState(
      await readFile(home.paths.addonsStateFile, "utf8"),
      home.paths.addonsStateFile,
    ).entries;
    expect(state["@community/comm"]?.enabled).toBe(false);

    const beforeStat = await stat(home.paths.addonsStateFile);
    await new Promise((r) => setTimeout(r, 20));
    (await setAddonEnabled(deps, "@community/comm", false))._unsafeUnwrap();
    const afterStat = await stat(home.paths.addonsStateFile);
    expect(afterStat.ino).toBe(beforeStat.ino);
    expect(afterStat.mtimeMs).toBe(beforeStat.mtimeMs);
  });

  test("enforces grant/revoke rules for community vs official addons", async () => {
    const home = await makeTempHome();
    const deps = makeDeps(home, [communitySource, officialSource]);

    // Official addon refuses manual grant changes
    const officialErr = (
      await setAddonGrants(deps, "@acme/skills", { env: ["TOKEN"] })
    )._unsafeUnwrapErr();
    expect(officialErr.code).toBe("PERMISSION_NOT_GRANTABLE");

    // Undeclared variable refused
    const undeclaredErr = (
      await setAddonGrants(deps, "@community/comm", { env: ["HOME"] })
    )._unsafeUnwrapErr();
    expect(undeclaredErr.code).toBe("PERMISSION_NOT_GRANTABLE");
    expect(undeclaredErr.message).toContain("HOME");

    // Valid grant succeeds and revocation removes variable
    (await setAddonGrants(deps, "@community/comm", { env: ["TOKEN", "API_URL"] }))._unsafeUnwrap();
    let state = decodeState(
      await readFile(home.paths.addonsStateFile, "utf8"),
      home.paths.addonsStateFile,
    ).entries;
    expect(state["@community/comm"]?.grants.env).toEqual(["TOKEN", "API_URL"]);

    (await setAddonGrants(deps, "@community/comm", { env: ["API_URL"] }))._unsafeUnwrap();
    state = decodeState(
      await readFile(home.paths.addonsStateFile, "utf8"),
      home.paths.addonsStateFile,
    ).entries;
    expect(state["@community/comm"]?.grants.env).toEqual(["API_URL"]);
  });
});
