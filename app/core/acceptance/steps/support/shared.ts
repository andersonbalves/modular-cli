/**
 * A directory built once and shared by the workers of one run. Cucumber runs `BeforeAll` in every
 * worker thread, so the file system is what they agree through.
 */
import { access, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const POLL_MS = 100;

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

export const createSharedResource = (
  path: string,
  user: string,
  build: (directory: string) => Promise<void>,
) => {
  const claim = `${path}.claim`;
  const ready = `${path}.ready`;
  const failed = `${path}.failed`;
  const users = `${path}.users`;

  const buildOnce = async (): Promise<void> => {
    const winner = await mkdir(claim).then(
      () => true,
      () => false,
    );
    if (winner) {
      try {
        await mkdir(path);
        await build(path);
        await writeFile(ready, "");
      } catch (cause) {
        await writeFile(failed, "");
        throw cause;
      }
      return;
    }
    while (!(await exists(ready))) {
      if (await exists(failed)) throw new Error("A preparação compartilhada falhou.");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  };

  return {
    async acquire(): Promise<void> {
      await mkdir(users, { recursive: true });
      await writeFile(join(users, user), "");
      await buildOnce();
    },
    /** The last user to leave removes everything. */
    async release(): Promise<void> {
      await rm(join(users, user), { force: true });
      const left = await readdir(users).catch(() => []);
      if (left.length > 0) return;
      await Promise.all(
        [path, claim, ready, failed, users].map((item) =>
          rm(item, { recursive: true, force: true }),
        ),
      );
    },
  };
};
