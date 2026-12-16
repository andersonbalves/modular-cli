import { join } from "node:path";
import { okAsync, ResultAsync, type CliError } from "@modular-cli/sdk";
import {
  installedPackagesOf,
  generationOfPointer,
} from "../../../domain/discovery/read-installed.js";
import { warning } from "../../../domain/home/warnings.js";
import type { AddonHomePort, AddonHomeSnapshot, CliHomePort } from "../../../ports.js";

const NONE: AddonHomeSnapshot = { packages: [], warnings: [] };

const parseJson = (
  text: string | undefined,
): { readonly ok: boolean; readonly value?: unknown } => {
  if (text === undefined) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
};

/**
 * Reads `addons/current`, then the generation's `package.json` and `package-lock.json`.
 * Without a pointer there are no installed addons; unreadable files degrade to a warning.
 */
export const createAddonHomeReader = (home: CliHomePort): AddonHomePort => ({
  read: (): ResultAsync<AddonHomeSnapshot, CliError> =>
    home.readText(home.paths.currentPointer).andThen((pointer) => {
      const generation = generationOfPointer(pointer);
      if (generation === undefined) {
        return okAsync<AddonHomeSnapshot, CliError>(
          pointer === undefined
            ? NONE
            : {
                packages: [],
                warnings: [
                  warning(
                    "ADDON_HOME_POINTER",
                    `${home.paths.currentPointer} não nomeia uma geração válida; nenhum addon instalado.`,
                  ),
                ],
              },
        );
      }
      const directory = join(home.paths.generationsDir, generation);
      return ResultAsync.combine([
        home.readText(join(directory, "package.json")),
        home.readText(join(directory, "package-lock.json")),
      ]).map(([packageText, lockText]): AddonHomeSnapshot => {
        const packageJson = parseJson(packageText);
        const lockfile = parseJson(lockText);
        if (!packageJson.ok || !lockfile.ok) {
          return {
            packages: [],
            warnings: [
              warning(
                "ADDON_HOME_UNREADABLE",
                `Não foi possível ler package.json e package-lock.json em ${directory}; nenhum addon instalado.`,
              ),
            ],
          };
        }
        return {
          packages: installedPackagesOf(
            packageJson.value,
            lockfile.value,
            join(directory, "node_modules"),
          ),
          warnings: [],
        };
      });
    }),
});
