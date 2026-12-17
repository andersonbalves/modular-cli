import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { pendingJournal, snapshotOf } from "./snapshot-fixtures.js";
import { globalNpmrcPath } from "./registry-config.js";
import { projectHealth, type CheckName } from "./health.js";

const byName = (snapshot: ReturnType<typeof snapshotOf>, name: CheckName) =>
  projectHealth(snapshot).find((finding) => finding.check === name)!;

describe("REQ-DIAG-01 health projection", () => {
  test("REQ-DIAG-01 a healthy home reports every check in a stable order", () => {
    expect(projectHealth(snapshotOf()).map((f) => [f.check, f.status])).toEqual([
      ["runtime", "ok"],
      ["home", "ok"],
      ["config", "ok"],
      ["state", "ok"],
      ["addons", "ok"],
      ["cache", "ok"],
      ["registry", "ok"],
      ["registry-reachability", "unavailable"],
      ["recovery", "ok"],
    ]);
  });

  test("REQ-DIAG-01 a corrupt cache and a pending journal are both flagged with next steps", () => {
    const snapshot = snapshotOf([{ name: "alpha" }], { cache: "{", journal: "{}" });
    for (const [name, code] of [
      ["cache", "CACHE_CORRUPT"],
      ["recovery", "JOURNAL_CORRUPT"],
    ] as const) {
      expect(byName(snapshot, name)).toMatchObject({ status: "error", code });
      expect(byName(snapshot, name).nextStep).toBeTruthy();
    }
  });

  test("REQ-DIAG-01 a well formed journal is a pending recovery", () => {
    const snapshot = snapshotOf([], { journal: pendingJournal });
    expect(byName(snapshot, "recovery").code).toBe("JOURNAL_PENDING");
  });

  test("REQ-DIAG-01 a journal that recovery would reject is corrupt, not pending", () => {
    const snapshot = snapshotOf([], { journal: JSON.stringify({ kind: "staged" }) });
    expect(byName(snapshot, "recovery").code).toBe("JOURNAL_CORRUPT");
  });

  test.each([
    ["stale", "CACHE_STALE"],
    ["missing", "CACHE_STALE"],
    ["invalid", "CACHE_INVALID_ENTRY"],
  ] as const)("REQ-DIAG-01 a %s cache entry is a warning", (cache, code) => {
    expect(byName(snapshotOf([{ name: "alpha", cache }]), "cache")).toMatchObject({
      status: "warning",
      code,
    });
  });

  test("REQ-DIAG-01 a missing home and cache are unavailable evidence, not health", () => {
    const empty = snapshotOf([], {
      state: undefined,
      pointer: undefined,
      packageJson: undefined,
      lockfile: undefined,
      cache: undefined,
    });
    const snapshot = { ...empty, homeExists: false };
    for (const name of ["home", "state", "addons", "cache"] as const) {
      expect(byName(snapshot, name).status).toBe("unavailable");
    }
  });

  test("REQ-DIAG-01 damaged config, state, pointer and generation are reported", () => {
    expect(byName(snapshotOf([], { config: ": [" }), "config").code).toBe("CONFIG_INVALID");
    expect(byName(snapshotOf([], { state: "{" }), "state").code).toBe("STATE_INVALID");
    expect(byName(snapshotOf([], { pointer: "x" }), "addons").code).toBe("ADDON_POINTER_INVALID");
    expect(byName(snapshotOf([], { lockfile: undefined }), "addons").code).toBe(
      "ADDON_HOME_UNREADABLE",
    );
  });

  test("REQ-DIAG-01 a snapshot that changed while read is indeterminate", () => {
    const snapshot = { ...snapshotOf(), changed: true };
    for (const name of ["addons", "cache", "recovery"] as const) {
      expect(byName(snapshot, name)).toMatchObject({
        status: "unavailable",
        code: "SNAPSHOT_CHANGED",
      });
    }
  });

  test("REQ-DIAG-01 only registry hosts are shown, never credentials or paths", () => {
    const snapshot = {
      ...snapshotOf(),
      envRegistries: {
        default: "https://user:secret-canary@registry.acme.test/path?token=secret-canary",
      },
      npmrc: [
        "@modular-cli:registry=http://localhost:48873/",
        "//localhost:48873/:_authToken=secret-canary",
        "_auth=secret-canary",
      ].join("\n"),
    };
    expect(byName(snapshot, "registry").message).toContain("registry.acme.test");
    expect(byName(snapshot, "registry").message).toContain("localhost:48873");
    expect(JSON.stringify(projectHealth(snapshot))).not.toContain("secret-canary");
  });

  test("REQ-DIAG-01 the user file wins over the global one", () => {
    const snapshot = {
      ...snapshotOf(),
      globalNpmrc: "registry=http://global.test/",
      npmrc: "registry=http://user.test/",
    };
    expect(byName(snapshot, "registry").message).toContain("default: user.test");
  });

  test.each([
    [{}, undefined, "linux", "/opt/node/bin/node", "/opt/node/etc/npmrc"],
    [{}, "prefix=/custom", "linux", "/opt/node/bin/node", "/custom/etc/npmrc"],
    [{ NPM_CONFIG_PREFIX: "/env" }, "prefix=/custom", "linux", "/n/bin/node", "/env/etc/npmrc"],
    [{ npm_config_globalconfig: "/g/npmrc" }, undefined, "linux", "/n/bin/node", "/g/npmrc"],
    [{}, undefined, "win32", "C:\\node\\node.exe", "C:\\node\\etc\\npmrc"],
  ])("REQ-DIAG-01 global npmrc of %j %s on %s", (env, user, platform, nodePath, expected) => {
    expect(globalNpmrcPath({ env, platform, nodePath }, user)).toBe(expected);
  });

  test("REQ-DIAG-01 an unusable registry URL is a warning that does not echo it", () => {
    const snapshot = { ...snapshotOf(), envRegistries: { default: "secret-canary" } };
    expect(byName(snapshot, "registry").code).toBe("REGISTRY_INVALID");
    expect(JSON.stringify(projectHealth(snapshot))).not.toContain("secret-canary");
  });

  test("REQ-DIAG-01 property: no file content reaches the report", () => {
    const content = fc.string().map((text) => `secret-canary${text}`);
    fc.assert(
      fc.property(content, content, content, (config, state, journal) => {
        const snapshot = snapshotOf([{ name: "alpha" }], {
          config: `cli:\n  ${config}: 1`,
          state: JSON.stringify({ schemaVersion: 1, addons: { alpha: { note: state } } }),
          journal,
        });
        expect(JSON.stringify(projectHealth(snapshot))).not.toContain("secret-canary");
      }),
    );
  });
});
