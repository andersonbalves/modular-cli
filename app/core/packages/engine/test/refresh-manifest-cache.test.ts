import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createAddonHomeReader } from "../src/adapters/outbound/filesystem/addon-home-reader.js";
import { createFsCliHome } from "../src/adapters/outbound/filesystem/fs-cli-home.js";
import { createManifestImporter } from "../src/adapters/outbound/inspection/manifest-importer.js";
import { refreshManifestCache } from "../src/application/boot/refresh-manifest-cache.js";
import { homePathsOf } from "../src/domain/home/cli-home-layout.js";
import { errAsync } from "@modular-cli/sdk";
import { engineErrors } from "../src/domain/errors/engine-errors.js";
import type { CliHomePort, ManifestImporterPort } from "../src/ports.js";
import { validManifestSource, writeAddonHome } from "./support/addon-home-fixture.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "modular-cli-cache-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const boot = async (failWrites = false) => {
  const paths = homePathsOf(dir);
  const fsHome = createFsCliHome(paths, { now: () => Date.now() });
  const home: CliHomePort = failWrites
    ? { ...fsHome, writeAtomic: () => errAsync(engineErrors.cliHomeUnavailable(dir)) }
    : fsHome;
  (await home.ensure())._unsafeUnwrap();
  const imported: string[] = [];
  const real = createManifestImporter();
  const importer: ManifestImporterPort = {
    importManifest: (target) => {
      imported.push(target.packageName);
      return real.importManifest(target);
    },
  };
  const run = async (cliVersion = "0.1.0", force = false) => {
    const { packages } = (await createAddonHomeReader(home).read())._unsafeUnwrap();
    const cacheText = (await home.readText(paths.manifestCache))._unsafeUnwrap();
    return (
      await refreshManifestCache(
        { importer, home },
        { installed: packages, cacheText, cliVersion, force },
      )
    )._unsafeUnwrap();
  };
  return { paths, imported, run };
};

describe("REQ-DISC-03/04/05 refreshManifestCache (integration)", () => {
  test("imports every package on the first boot and writes the cache without functions", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }, { name: "@acme/b" }]);
    const { paths, imported, run } = await boot();
    const result = await run();
    expect(imported.sort()).toEqual(["@acme/a", "@acme/b"]);
    expect(result.warnings).toEqual([]);
    const text = await readFile(paths.manifestCache, "utf8");
    expect(text).not.toContain("loadHeadless");
    expect(Object.keys(JSON.parse(text).entries)).toEqual(["@acme/a", "@acme/b"]);
  });

  test("a warm boot imports nothing", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }]);
    const { imported, run } = await boot();
    await run();
    imported.length = 0;
    const result = await run();
    expect(imported).toEqual([]);
    expect(result.entries["@acme/a"]!.status).toBe("valid");
  });

  test("a package updated outside the CLI is the only one imported again", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }, { name: "@acme/b" }]);
    const { imported, run } = await boot();
    await run();
    imported.length = 0;
    await writeAddonHome(dir, [{ name: "@acme/a", version: "2.0.0" }, { name: "@acme/b" }], "2");
    await run();
    expect(imported).toEqual(["@acme/a"]);
  });

  test("a CLI version change rebuilds every entry once", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }, { name: "@acme/b" }]);
    const { imported, run } = await boot();
    await run("0.1.0");
    imported.length = 0;
    await run("0.2.0");
    expect(imported.sort()).toEqual(["@acme/a", "@acme/b"]);
    imported.length = 0;
    await run("0.2.0");
    expect(imported).toEqual([]);
  });

  test("force rebuilds everything", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }]);
    const { imported, run } = await boot();
    await run();
    imported.length = 0;
    await run("0.1.0", true);
    expect(imported).toEqual(["@acme/a"]);
  });

  test("a truncated cache is rebuilt with exactly one warning and a valid file is written", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }]);
    const { paths, run } = await boot();
    await writeFile(paths.manifestCache, '{"schemaVersion":1,"cliV');
    const result = await run();
    expect(result.warnings.map((w) => w.code)).toEqual(["CACHE_REBUILT"]);
    expect(JSON.parse(await readFile(paths.manifestCache, "utf8")).entries["@acme/a"].status).toBe(
      "valid",
    );
    expect((await run()).warnings).toEqual([]);
  });

  test("an invalid manifest is stored as invalid with its code and not imported again", async () => {
    await writeAddonHome(dir, [
      { name: "@acme/good" },
      {
        name: "@acme/old",
        source: validManifestSource("old").replace("apiVersion: 1", "apiVersion: 2"),
      },
      { name: "@acme/throws", source: 'throw new Error("boom");' },
    ]);
    const { imported, run } = await boot();
    const first = await run();
    expect(first.entries["@acme/good"]!.status).toBe("valid");
    expect(first.entries["@acme/old"]).toMatchObject({
      status: "invalid",
      error: "UNSUPPORTED_API_VERSION",
    });
    expect(first.entries["@acme/throws"]).toMatchObject({
      status: "invalid",
      error: "ADDON_LOAD_FAILED",
    });
    imported.length = 0;
    const second = await run();
    expect(imported).toEqual([]);
    expect(second.entries["@acme/old"]!.status).toBe("invalid");
  });

  test("an uninstalled package is dropped from the cache", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }, { name: "@acme/b" }]);
    const { run } = await boot();
    await run();
    await writeAddonHome(dir, [{ name: "@acme/a" }], "2");
    expect(Object.keys((await run()).entries)).toEqual(["@acme/a"]);
  });

  test("a cache that cannot be written warns and still returns the entries", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }]);
    const { run } = await boot(true);
    const result = await run();
    expect(result.warnings.map((w) => w.code)).toEqual(["CACHE_WRITE_FAILED"]);
    expect(result.entries["@acme/a"]!.status).toBe("valid");
  });

  test("a package with a missing entry module is invalid with ADDON_LOAD_FAILED", async () => {
    await writeAddonHome(dir, [{ name: "@acme/a" }]);
    await rm(join(dir, "addons", "generations", "1", "node_modules", "@acme", "a", "index.js"));
    const { run } = await boot();
    expect((await run()).entries["@acme/a"]).toMatchObject({
      status: "invalid",
      error: "ADDON_LOAD_FAILED",
    });
  });
});
