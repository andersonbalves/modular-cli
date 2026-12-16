import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Like a real addon: the manifest module imports nothing. */
const addonSource = (id: string): string => `
export default {
  id: "${id}", name: "${id}", version: "1.0.0", apiVersion: 1, description: "Bench addon ${id}",
  commands: [{
    path: ["${id}", "run"], summary: "Runs",
    resolveMode: () => "headless",
    loadHeadless: async () => ({ execute: () => undefined }),
  }],
};
`;

/** A CLI home with `count` installed addons and no manifest cache. */
export const writeAddonHome = async (home: string, count: number): Promise<void> => {
  const generation = join(home, "addons", "generations", "1");
  const dependencies: Record<string, string> = {};
  const packages: Record<string, unknown> = { "": {} };
  for (let index = 1; index <= count; index += 1) {
    const id = `bench-${String(index).padStart(3, "0")}`;
    const name = `@bench/${id}`;
    const directory = join(generation, "node_modules", name);
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, "package.json"),
      JSON.stringify({ name, version: "1.0.0", type: "module", exports: "./index.js" }),
    );
    await writeFile(join(directory, "index.js"), addonSource(id));
    dependencies[name] = "*";
    packages[`node_modules/${name}`] = {
      version: "1.0.0",
      resolved: `https://registry.example.test/${name}.tgz`,
      integrity: `sha512-${id}`,
    };
  }
  await mkdir(generation, { recursive: true });
  await writeFile(join(generation, "package.json"), JSON.stringify({ dependencies }));
  await writeFile(
    join(generation, "package-lock.json"),
    JSON.stringify({ lockfileVersion: 3, packages }),
  );
  await writeFile(join(home, "addons", "current"), "1\n");
};
