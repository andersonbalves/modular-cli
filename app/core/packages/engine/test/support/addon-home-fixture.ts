import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface FixturePackage {
  readonly name: string;
  readonly version?: string;
  readonly integrity?: string;
  readonly resolved?: string;
  /** Source of the entry module. Defaults to a valid single-command manifest. */
  readonly source?: string;
}

export const validManifestSource = (id: string, extra = ""): string => `
export default {
  id: ${JSON.stringify(id)}, name: ${JSON.stringify(id)}, version: "1.0.0", apiVersion: 1,
  description: "Addon ${id}",
  commands: [{ path: [${JSON.stringify(id)}, "list"], summary: "Lista",
    loadHeadless: async () => ({ execute: () => ({ isOk: () => true }) }) }],
  ${extra}
};`;

/** Writes an addon home generation (npm project) with the given packages and points `current` to it. */
export const writeAddonHome = async (
  home: string,
  packages: readonly FixturePackage[],
  generation = "1",
): Promise<void> => {
  const directory = join(home, "addons", "generations", generation);
  await mkdir(join(directory, "node_modules"), { recursive: true });
  const lock: Record<string, unknown> = { "": {} };
  for (const pkg of packages) {
    const packageDir = join(directory, "node_modules", pkg.name);
    await mkdir(packageDir, { recursive: true });
    await writeFile(
      join(packageDir, "package.json"),
      JSON.stringify({
        name: pkg.name,
        version: pkg.version ?? "1.0.0",
        type: "module",
        exports: "./index.js",
      }),
    );
    await writeFile(
      join(packageDir, "index.js"),
      pkg.source ?? validManifestSource(pkg.name.split("/").pop()!),
    );
    lock[`node_modules/${pkg.name}`] = {
      version: pkg.version ?? "1.0.0",
      resolved: pkg.resolved ?? `https://registry.acme.test/${pkg.name}.tgz`,
      integrity: pkg.integrity ?? `sha512-${pkg.name}`,
    };
  }
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({ dependencies: Object.fromEntries(packages.map((p) => [p.name, "*"])) }),
  );
  await writeFile(
    join(directory, "package-lock.json"),
    JSON.stringify({ lockfileVersion: 3, packages: lock }),
  );
  await writeFile(join(home, "addons", "current"), `${generation}\n`);
};
