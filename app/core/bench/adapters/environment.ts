import { execFileSync } from "node:child_process";
import { cpus, release, totalmem } from "node:os";

const output = (command: string, args: readonly string[]): string => {
  try {
    return execFileSync(command, args, { encoding: "utf8" }).trim();
  } catch {
    return "unavailable";
  }
};

/** Facts a measurement is only comparable under. */
export const readEnvironment = () => ({
  revision: output("git", ["rev-parse", "HEAD"]),
  dirty: output("git", ["status", "--porcelain", "--untracked-files=no"]) !== "",
  platform: `${process.platform}-${process.arch} ${release()}`,
  cpu: cpus()[0]?.model ?? "unknown",
  cpus: cpus().length,
  memoryBytes: totalmem(),
  node: process.version,
  pnpm: output("pnpm", ["--version"]),
  npm: output("npm", ["--version"]),
  rustc: output("rustc", ["--version"]),
});
