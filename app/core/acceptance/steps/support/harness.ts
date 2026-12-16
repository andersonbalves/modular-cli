import { execFile, spawn, type ChildProcess } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const acceptanceDir = fileURLToPath(new URL("../../", import.meta.url));
const coreDir = join(acceptanceDir, "..");

export const REGISTRY = "http://localhost:58873/";
export const ENTRY = join(acceptanceDir, "support", "modular-cli-test.mjs");
const FIXTURES = join(acceptanceDir, "fixtures", "addons");
const LIFECYCLE_FIXTURES = join(acceptanceDir, "fixtures", "lifecycle");
export const NPMRC = join(coreDir, ".npmrc");

const npm = (args: readonly string[], cwd: string) =>
  run("npm", ["--userconfig", NPMRC, "--registry", REGISTRY, ...args], { cwd });

/** Fails fast with a clear message when the harness cannot work. */
const requireRegistry = async (): Promise<void> => {
  try {
    const response = await fetch(`${REGISTRY}-/ping`);
    if (!response.ok) throw new Error(`status ${response.status}`);
  } catch (cause) {
    throw new Error(
      `A Verdaccio não responde em ${REGISTRY} (${String(cause)}). Suba o registro com "task registry:up".`,
    );
  }
};

let template: string | undefined;

/**
 * Publishes every fixture addon to Verdaccio and installs them with the system npm into an addon
 * home generation, so `resolved` and `integrity` in the lockfile are real (design D10). Runs once.
 */
export const buildTemplateHome = async (): Promise<string> => {
  if (template !== undefined) return template;
  await requireRegistry();
  const names = (await readdir(FIXTURES, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const packages: string[] = [];
  for (const name of names) {
    const packageName = `@modular-cli/fixture-${name}`;
    packages.push(packageName);
    await npm(["unpublish", packageName, "--force"], FIXTURES).catch(() => undefined);
    await npm(["publish", "--ignore-scripts"], join(FIXTURES, name));
  }

  const lifecycleNames = (
    await readdir(LIFECYCLE_FIXTURES, { withFileTypes: true }).catch(() => [])
  )
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  for (const name of lifecycleNames) {
    const packageName = `@modular-cli/fixture-${name}`;
    await npm(["unpublish", packageName, "--force"], LIFECYCLE_FIXTURES).catch(() => undefined);
    await npm(["publish", "--ignore-scripts"], join(LIFECYCLE_FIXTURES, name));
  }

  const home = await mkdtemp(join(tmpdir(), "modular-cli-acceptance-template-"));
  const generation = join(home, "addons", "generations", "1");
  await mkdir(generation, { recursive: true });
  await writeFile(
    join(generation, "package.json"),
    JSON.stringify({
      name: "modular-cli-addon-home",
      private: true,
      dependencies: Object.fromEntries(packages.map((packageName) => [packageName, "1.0.0"])),
    }),
  );
  await npm(["install", "--ignore-scripts", "--no-audit", "--no-fund"], generation);
  await writeFile(join(home, "addons", "current"), "1\n");
  template = home;
  return home;
};

export const disposeTemplateHome = async (): Promise<void> => {
  if (template !== undefined) await rm(template, { recursive: true, force: true });
  template = undefined;
};

/** A fresh CLI home: a copy of the installed fixtures, or empty. */
export const makeHome = async (withFixtures: boolean): Promise<string> => {
  const home = await mkdtemp(join(tmpdir(), "modular-cli-acceptance-"));
  if (withFixtures) await cp(await buildTemplateHome(), home, { recursive: true });
  return home;
};

export interface CliResult {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
}

export interface RunningCli {
  readonly child: ChildProcess;
  readonly finished: Promise<CliResult>;
  stderrContains(text: string): Promise<void>;
}

/** Splits `a "b c" d` into arguments; enough for the feature files. */
export const splitArguments = (line: string): string[] =>
  [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((match) => match[1] ?? match[2] ?? "");

/** Runs the test entry with the same CLI code as the shipped binary (fixture policy). */
export const startCli = (
  args: readonly string[],
  env: Readonly<Record<string, string>>,
): RunningCli => startCommand(process.execPath, [ENTRY, ...args], env);

/** Runs any executable, such as a CLI installed from the registry, with the given environment. */
export const startCommand = (
  command: string,
  args: readonly string[],
  env: Readonly<Record<string, string>>,
): RunningCli => {
  const child = spawn(command, [...args], {
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      NPM_CONFIG_USERCONFIG: NPMRC,
      npm_config_fetch_retries: "0",
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  const waiters: { text: string; resolve: () => void }[] = [];
  child.stdout?.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
    for (const waiter of waiters.filter((candidate) => stderr.includes(candidate.text))) {
      waiter.resolve();
    }
  });
  const finished = new Promise<CliResult>((resolve) =>
    child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr })),
  );
  return {
    child,
    finished,
    stderrContains: (text) =>
      new Promise<void>((resolve) => {
        if (stderr.includes(text)) resolve();
        else waiters.push({ text, resolve });
      }),
  };
};
