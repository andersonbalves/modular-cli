import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { threadId } from "node:worker_threads";
import { createSharedResource } from "./shared.ts";

const run = promisify(execFile);

const acceptanceDir = fileURLToPath(new URL("../../", import.meta.url));
const coreDir = join(acceptanceDir, "..");
export const EXAMPLES_DIR = join(coreDir, "..", "addons-examples", "packages");

export const REGISTRY = "http://localhost:48873/";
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

/** Publishes every fixture addon to Verdaccio and installs them into `home` (design D10). */
const buildTemplate = async (home: string): Promise<void> => {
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
};

// Worker threads share the pid, so one run has one template whatever its worker count.
const TEMPLATE = join(tmpdir(), `modular-cli-acceptance-template-${process.pid}`);
const template = createSharedResource(TEMPLATE, String(threadId), buildTemplate);

export const acquireTemplateHome = (): Promise<void> => template.acquire();
export const releaseTemplateHome = (): Promise<void> => template.release();

/** A fresh CLI home: a copy of the installed fixtures, or empty. */
export const makeHome = async (withFixtures: boolean): Promise<string> => {
  const home = await mkdtemp(join(tmpdir(), "modular-cli-acceptance-"));
  if (withFixtures) await cp(TEMPLATE, home, { recursive: true });
  return home;
};

/** Splits `a "b c" d` into arguments; enough for the feature files. */
export const splitArguments = (line: string): string[] =>
  [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((match) => match[1] ?? match[2] ?? "");

/** The environment of a scenario launch: the local registry, without npm retries. */
export const launchEnv = (env: Readonly<Record<string, string>>): Record<string, string> => ({
  NPM_CONFIG_USERCONFIG: NPMRC,
  npm_config_fetch_retries: "0",
  ...env,
});
