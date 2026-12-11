import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const projectRoot = join(import.meta.dirname, "..", "..");
const scratchRoot = join(import.meta.dirname, ".scratch");
const fixturesRoot = join(import.meta.dirname, "fixtures");

export type GateResult = { status: number; output: string };

/**
 * Copies `fixtures/<fixture>.fixture` to `.scratch/<target>` (git-ignored) so the real gate
 * commands see a normal file at the path a rule keys on (for example `src/domain/clock.ts`).
 * Returns the path relative to the project root.
 */
export const stageFixture = (fixture: string, target: string): string => {
  const destination = join(scratchRoot, target);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(join(fixturesRoot, `${fixture}.fixture`), destination);
  return destination.slice(projectRoot.length + 1);
};

export const stageFile = (target: string, content: string): string => {
  const destination = join(scratchRoot, target);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
  return destination.slice(projectRoot.length + 1);
};

export const readStaged = (relativePath: string): string =>
  readFileSync(join(projectRoot, relativePath), "utf8");

/** Each test file owns one namespace (first path segment) so parallel files never clobber each other. */
export const clearScratch = (namespace: string): void =>
  rmSync(join(scratchRoot, namespace), { recursive: true, force: true });

export const runBin = (bin: string, args: string[]): GateResult => {
  const result = spawnSync(join(projectRoot, "node_modules", ".bin", bin), args, {
    cwd: projectRoot,
    encoding: "utf8",
  });
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` };
};

/** Gate commands pointed at a staged file: the scratch directory is git-ignored, so ignores are lifted. */
export const formatCheck = (file: string): GateResult =>
  runBin("oxfmt", ["--check", "--ignore-path", "/dev/null", file]);
export const lint = (file: string): GateResult => runBin("oxlint", ["--no-ignore", file]);

/**
 * Runs the real type-check configuration (`tsconfig.json`) over the staged files only: a generated
 * `tsconfig.json` in the scratch namespace extends it and narrows `include`.
 */
export const typecheck = (namespace: string): GateResult => {
  const config = stageFile(
    `${namespace}/tsconfig.json`,
    JSON.stringify({
      extends: join(projectRoot, "tsconfig.json"),
      include: ["./**/*.ts"],
      exclude: [],
    }),
  );
  return runBin("tsc", ["--noEmit", "-p", config]);
};

export const runNode = (args: string[]): GateResult => {
  const result = spawnSync(process.execPath, args, { cwd: projectRoot, encoding: "utf8" });
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` };
};
