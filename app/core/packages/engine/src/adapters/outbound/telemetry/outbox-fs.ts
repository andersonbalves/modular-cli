import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { ResultAsync } from "@modular-cli/sdk";
import { engineErrors } from "../../../domain/errors/engine-errors.js";
import type { OutboxPort } from "../../../ports.js";
import { writeFileAtomic } from "../filesystem/atomic-write.js";

const OUTBOX_FILE = /\.jsonl$/;

/** The outbox directory on the local file system. Files are private to the user (mode 0600). */
export const createFsOutbox = (directory: string): OutboxPort => ({
  list: () =>
    ResultAsync.fromPromise(
      (async () => {
        const names = await readdir(directory).catch((error: unknown) => {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
          throw error;
        });
        const entries = await Promise.all(
          names
            .filter((name) => OUTBOX_FILE.test(name))
            .map(async (name) => {
              const info = await stat(join(directory, name)).catch(() => undefined);
              return info === undefined ? [] : [{ name, size: info.size }];
            }),
        );
        return entries.flat();
      })(),
      engineErrors.hostFailure,
    ),

  remove: (name) =>
    ResultAsync.fromPromise(rm(join(directory, name), { force: true }), engineErrors.hostFailure),

  write: (name, content) =>
    ResultAsync.fromPromise(
      writeFileAtomic(join(directory, name), content, { mode: 0o600 }),
      engineErrors.hostFailure,
    ),
});
