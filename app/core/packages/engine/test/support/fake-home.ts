/** In-memory `CliHomePort` for unit twins: files are a map, writes are recorded in it. */
import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { homePathsOf } from "../../src/domain/home/cli-home-layout.js";
import type { CliHomePort } from "../../src/ports.js";

export const fakePaths = homePathsOf("/home/u/.modular-cli");

export const fakeHome = (
  initial: Readonly<Record<string, string>> = {},
  options: { readonly failReads?: boolean; readonly failWrites?: boolean } = {},
) => {
  const files = new Map(Object.entries(initial));
  const broken = () => errAsync(cliError.internal("UNEXPECTED_FAILURE", "falha simulada"));
  const home: CliHomePort = {
    paths: fakePaths,
    ensure: () => okAsync([]),
    readText: (path) => (options.failReads ? broken() : okAsync(files.get(path))),
    fileMode: (path) => okAsync(files.has(path) ? 0o600 : undefined),
    writeAtomic: (path, content) => {
      if (options.failWrites) return broken();
      files.set(path, content);
      return okAsync(undefined);
    },
  };
  return { home, files };
};
