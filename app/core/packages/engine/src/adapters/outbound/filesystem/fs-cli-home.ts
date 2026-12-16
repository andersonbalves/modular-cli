import { access, constants, mkdir, readFile, stat } from "node:fs/promises";
import { cliError, ResultAsync, type CliError } from "@modular-cli/sdk";
import { directoriesToEnsure, type HomePaths } from "../../../domain/home/cli-home-layout.js";
import { engineErrors } from "../../../domain/errors/engine-errors.js";
import type { CliHomePort } from "../../../ports.js";
import { removeStaleTemps, writeFileAtomic } from "./atomic-write.js";

const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException).code === "ENOENT" ||
  (error as NodeJS.ErrnoException).code === "ENOTDIR";

const unreadable = (path: string, cause: unknown): CliError =>
  cliError.internal("FILE_UNREADABLE", `Não foi possível ler ${path}.`, {
    details: { path },
    cause,
  });

export interface FsCliHomeOptions {
  readonly now: () => number;
}

/** CLI home on the local file system. Reads take no locks; writes are atomic. */
export const createFsCliHome = (paths: HomePaths, options: FsCliHomeOptions): CliHomePort => ({
  paths,

  ensure: () =>
    ResultAsync.fromPromise(
      (async () => {
        for (const directory of directoriesToEnsure(paths)) {
          await mkdir(directory, { recursive: true });
        }
        await access(paths.root, constants.W_OK);
        await Promise.all(
          [paths.root, paths.stateDir, paths.addonsDir].map((directory) =>
            removeStaleTemps(directory, options.now()),
          ),
        );
        return [];
      })(),
      (cause) => engineErrors.cliHomeUnavailable(paths.root, cause),
    ),

  readText: (path) =>
    ResultAsync.fromPromise(
      readFile(path, "utf8").catch((error: unknown) => {
        if (isMissing(error)) return undefined;
        throw error;
      }),
      (cause) => unreadable(path, cause),
    ),

  fileMode: (path) =>
    ResultAsync.fromPromise(
      stat(path).then(
        (info) => info.mode,
        (error: unknown) => {
          if (isMissing(error)) return undefined;
          throw error;
        },
      ),
      (cause) => unreadable(path, cause),
    ),

  writeAtomic: (path, content, writeOptions) =>
    ResultAsync.fromPromise(writeFileAtomic(path, content, writeOptions), (cause) =>
      engineErrors.cliHomeUnavailable(paths.root, cause),
    ),
});
