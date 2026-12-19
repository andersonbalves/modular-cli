import type { DiagnosticSnapshot } from "./snapshot.js";

/** A journal that recovery accepts. */
export const pendingJournal = JSON.stringify({
  schemaVersion: 1,
  operation: "install",
  kind: "staged",
  targetGeneration: 2,
  desiredState: {},
  desiredCache: { schemaVersion: 1, cliVersion: "1.0.0", entries: {} },
  removeSecrets: [],
});

/** A healthy home with one installed addon, its cache current. Test data only. */
export const addonManifest = (id: string, path: readonly string[] = [id, "run"]) => ({
  id,
  apiVersion: 1,
  description: `Addon ${id}`,
  commands: [
    {
      path,
      summary: `Executa ${id}`,
      args: [{ name: "name" }],
      options: [{ name: "token", type: "string", description: "Token", default: "secret-canary" }],
    },
  ],
  permissions: { auth: true, env: ["HOME"] },
  configFields: [],
});

export interface InstalledFixture {
  readonly name: string;
  readonly path?: readonly string[];
  readonly enabled?: boolean;
  readonly cache?: "current" | "stale" | "invalid" | "missing";
}

export const snapshotOf = (
  addons: readonly InstalledFixture[] = [{ name: "alpha" }],
  overrides: Partial<DiagnosticSnapshot["files"]> = {},
): DiagnosticSnapshot => {
  const version = (cache: InstalledFixture["cache"]) => (cache === "stale" ? "0.9.0" : "1.0.0");
  return {
    runtime: { cliVersion: "1.0.0", sdkVersion: "0.1.0", nodeVersion: "26.0.0", platform: "linux" },
    homePath: "/home/u/.modular-cli",
    homeExists: true,
    nodeModulesDir: "/home/u/.modular-cli/addons/generations/1/node_modules",
    changed: false,
    envRegistries: {},
    globalNpmrc: undefined,
    npmrc: undefined,
    files: {
      config: undefined,
      state: JSON.stringify({
        schemaVersion: 1,
        addons: Object.fromEntries(
          addons.map((addon) => [
            addon.name,
            {
              enabled: addon.enabled ?? true,
              origin: "tarball",
              installedAt: "2026-01-01T00:00:00.000Z",
              grants: { env: [], spawn: [] },
            },
          ]),
        ),
      }),
      pointer: "1\n",
      packageJson: JSON.stringify({
        dependencies: Object.fromEntries(addons.map((addon) => [addon.name, "1.0.0"])),
      }),
      lockfile: JSON.stringify({
        packages: Object.fromEntries(
          addons.map((addon) => [`node_modules/${addon.name}`, { version: "1.0.0" }]),
        ),
      }),
      cache: JSON.stringify({
        schemaVersion: 1,
        cliVersion: "1.0.0",
        entries: Object.fromEntries(
          addons
            .filter((addon) => addon.cache !== "missing")
            .map((addon) => [
              addon.name,
              addon.cache === "invalid"
                ? { key: { version: "1.0.0" }, status: "invalid", error: "INVALID_MANIFEST" }
                : {
                    key: { version: version(addon.cache) },
                    status: "valid",
                    manifest: addonManifest(addon.name, addon.path),
                  },
            ]),
        ),
      }),
      journal: undefined,
      ...overrides,
    },
  };
};
