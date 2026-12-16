import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rewriteReleaseManifest } from "./release-manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const registry = (process.env.MODULAR_CLI_REGISTRY ?? "http://localhost:58873").replace(/\/$/, "");
const env = { ...process.env, NPM_CONFIG_USERCONFIG: join(root, ".npmrc") };
const run = (command, args, cwd = root, quiet = false) => {
  const result = spawnSync(command, args, { cwd, env, stdio: quiet ? "ignore" : "inherit" });
  if (result.error || result.status !== 0)
    throw result.error ?? new Error(`${command} failed (${result.status})`);
};

async function main() {
  const response = await fetch(`${registry}/-/ping`, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`Registry unavailable: ${registry}`);
  run("pnpm", ["run", "build"]);
  run(process.execPath, ["packages/runtime/build-runtimes.mjs"]);
  const cli = JSON.parse(await readFile(join(root, "packages/cli/package.json"), "utf8"));
  const stamp = new Date().toISOString().replace(/[-:.]/g, "");
  const version = `${cli.version.replace(/-.*/, "")}-dev.${stamp}`;
  const temp = await mkdtemp(join(tmpdir(), "modular-cli-release-"));
  try {
    const runtimeTargets = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"];
    for (const target of runtimeTargets) {
      const source = join(root, "packages/runtime/dist", `runtime-${target}`);
      const dest = join(temp, `runtime-${target}`);
      await cp(source, dest, { recursive: true, dereference: true });
      const manifestPath = join(dest, "package.json");
      const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
      if (manifest.version !== cli.version)
        throw new Error(`${manifest.name} version ${manifest.version} differs from ${cli.version}`);
      await writeFile(
        manifestPath,
        JSON.stringify(rewriteReleaseManifest(manifest, version), null, 2) + "\n",
      );
      run("npm", [
        "publish",
        dest,
        "--tag",
        "dev",
        "--registry",
        registry,
        "--ignore-scripts",
        "--loglevel",
        "error",
      ]);
    }
    const packages = [
      "module-api",
      "engine",
      "modules/addon-manager",
      "modules/auth-manager",
      "modules/config-manager",
      "modules/self-manager",
      "cli",
    ];
    for (const name of packages) {
      const source = join(root, "packages", name);
      const manifest = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
      if (manifest.version !== cli.version)
        throw new Error(`${manifest.name} version ${manifest.version} differs from ${cli.version}`);
      const packDir = join(temp, "pack");
      await rm(packDir, { recursive: true, force: true });
      await mkdir(packDir);
      run("pnpm", ["pack", "--pack-destination", packDir], source, true);
      const archive = (await readdir(packDir)).find((entry) => entry.endsWith(".tgz"));
      if (!archive) throw new Error(`Could not pack ${manifest.name}`);
      const unpack = join(temp, "unpack");
      await rm(unpack, { recursive: true, force: true });
      await mkdir(unpack);
      run("tar", ["-xzf", join(packDir, archive), "-C", unpack]);
      const dir = join(unpack, "package");
      const manifestPath = join(dir, "package.json");
      const packed = JSON.parse(await readFile(manifestPath, "utf8"));
      await writeFile(
        manifestPath,
        JSON.stringify(rewriteReleaseManifest(packed, version), null, 2) + "\n",
      );
      run("npm", [
        "publish",
        dir,
        "--tag",
        "dev",
        "--registry",
        registry,
        "--ignore-scripts",
        "--loglevel",
        "error",
      ]);
    }
    console.log(`Published core release ${version} with tag dev to ${registry}`);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`release: ${error.message}`);
  process.exitCode = 1;
});
