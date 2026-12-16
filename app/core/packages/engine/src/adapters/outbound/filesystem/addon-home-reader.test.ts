import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import { createAddonHomeReader } from "./addon-home-reader.js";
import { createFsCliHome } from "./fs-cli-home.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "modular-cli-addonhome-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const setup = async (): Promise<ReturnType<typeof createAddonHomeReader>> => {
  const paths = homePathsOf(dir);
  const home = createFsCliHome(paths, { now: () => Date.now() });
  (await home.ensure())._unsafeUnwrap();
  return createAddonHomeReader(home);
};

const generation = async (n: string, packageJson: unknown, lock: unknown): Promise<void> => {
  const directory = join(dir, "addons", "generations", n);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "package.json"), JSON.stringify(packageJson));
  await writeFile(join(directory, "package-lock.json"), JSON.stringify(lock));
};

describe("REQ-DISC-07 addon home reader", () => {
  test("an absent pointer means no installed addons", async () => {
    expect((await (await setup()).read())._unsafeUnwrap()).toEqual({ packages: [], warnings: [] });
  });

  test("reads the generation named by the pointer", async () => {
    const reader = await setup();
    await generation(
      "2",
      { dependencies: { "@acme/a": "^1" } },
      {
        packages: {
          "node_modules/@acme/a": {
            version: "1.0.0",
            resolved: "https://r.test/a.tgz",
            integrity: "sha512-a",
          },
        },
      },
    );
    await generation("1", { dependencies: {} }, { packages: {} });
    await writeFile(join(dir, "addons", "current"), "2\n");
    const snapshot = (await reader.read())._unsafeUnwrap();
    expect(snapshot.packages.map((p) => p.packageName)).toEqual(["@acme/a"]);
    expect(snapshot.packages[0]!.directory).toBe(
      join(dir, "addons", "generations", "2", "node_modules", "@acme", "a"),
    );
  });

  test("a malformed pointer warns and installs nothing", async () => {
    const reader = await setup();
    await writeFile(join(dir, "addons", "current"), "../../x");
    const snapshot = (await reader.read())._unsafeUnwrap();
    expect(snapshot.packages).toEqual([]);
    expect(snapshot.warnings.map((w) => w.code)).toEqual(["ADDON_HOME_POINTER"]);
  });

  test("an unreadable generation warns and installs nothing", async () => {
    const reader = await setup();
    await writeFile(join(dir, "addons", "current"), "1");
    expect((await reader.read())._unsafeUnwrap().warnings.map((w) => w.code)).toEqual([
      "ADDON_HOME_UNREADABLE",
    ]);
    await generation("1", {}, {});
    await writeFile(join(dir, "addons", "generations", "1", "package-lock.json"), "{");
    expect((await reader.read())._unsafeUnwrap().warnings.map((w) => w.code)).toEqual([
      "ADDON_HOME_UNREADABLE",
    ]);
  });
});
