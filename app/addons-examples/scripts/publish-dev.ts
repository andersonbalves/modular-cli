import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const flag = process.argv.indexOf("--root");
const root = resolve(flag >= 0 ? (process.argv[flag + 1] ?? ".") : ".");
const registry = (process.env["MODULAR_CLI_REGISTRY"] ?? "http://localhost:48873").replace(
  /\/$/,
  "",
);
const checkCommand = process.env["MODULAR_CLI_PUBLISH_CHECK"] ?? "pnpm run check";

const fail = (message: string): never => {
  console.error(`error: ${message}`);
  process.exit(1);
};

const sh = (command: string, args: string[] = []): number =>
  spawnSync(command, args, { cwd: root, stdio: "inherit", shell: args.length === 0 }).status ?? 1;

const reachable = await fetch(`${registry}/-/ping`, { signal: AbortSignal.timeout(3000) }).then(
  (response) => response.ok,
  () => false,
);
if (!reachable) {
  console.error(`error: the local registry is not reachable at ${registry}.`);
  fail("start it with: task registry:up   (from the repository root)");
}

if (sh("pnpm", ["run", "build"]) !== 0) fail("the build failed; nothing was published");
if (sh(checkCommand) !== 0) fail("the project check failed; nothing was published");

type Manifest = { name?: string; version?: string; private?: boolean };
const packagesDir = join(root, "packages");
const manifestPaths = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(packagesDir, entry.name, "package.json"))
  // A stray directory such as the ignored `packages/node_modules/.vite` is not a package.
  .filter((path) => existsSync(path));

const stamp = new Date().toISOString().replace(/[-:.]/g, "");
const originals = new Map<string, string>();
const published: string[] = [];

try {
  for (const path of manifestPaths) {
    const text = readFileSync(path, "utf8");
    const manifest = JSON.parse(text) as Manifest;
    if (manifest.private || !manifest.name || !manifest.version) continue;
    const version = `${manifest.version.replace(/-.*$/, "")}-dev.${stamp}`;
    originals.set(path, text);
    writeFileSync(path, `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
    published.push(`${manifest.name}@${version}`);
  }
  if (published.length === 0) throw new Error("no public packages found to publish");

  const status = sh("pnpm", [
    "-r",
    "publish",
    "--tag",
    "dev",
    "--no-git-checks",
    "--registry",
    registry,
  ]);
  if (status !== 0) throw new Error("publishing failed; manifests restored");
} catch (error) {
  console.error(`error: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  for (const [path, text] of originals) writeFileSync(path, text);
}

if (process.exitCode !== 1) {
  for (const entry of published) console.log(`published ${entry} (dev)`);
}
