import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ResultAsync } from "@modular-cli/sdk";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import { entryOfPackage } from "../../domain/discovery/read-installed.js";
import type { ImportTarget, ManifestImporterPort } from "../../ports.js";

const importDefault = async ({ directory }: ImportTarget): Promise<unknown> => {
  const packageJson: unknown = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  const entry = join(directory, entryOfPackage(packageJson));
  const loaded = (await import(pathToFileURL(entry).href)) as { default?: unknown };
  return loaded.default;
};

/** Dynamic `import()` of a package entry; any failure becomes `ADDON_LOAD_FAILED` naming the package. */
export const createManifestImporter = (): ManifestImporterPort => ({
  importManifest: (target) =>
    ResultAsync.fromPromise(importDefault(target), (cause) =>
      engineErrors.addonLoadFailed(target.packageName, cause),
    ),
});
