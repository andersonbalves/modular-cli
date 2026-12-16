import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const registry = process.env.MODULAR_CLI_REGISTRY ?? "http://localhost:48873";
const dir = await mkdtemp(join(tmpdir(), "modular-cli-installed-"));
try {
  const env = { ...process.env, NPM_CONFIG_USERCONFIG: join(root, ".npmrc") };
  execFileSync(
    "npm",
    [
      "install",
      "-g",
      "@modular-cli/cli@dev",
      "--prefix",
      dir,
      "--registry",
      registry,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--loglevel",
      "error",
    ],
    { env, stdio: "inherit" },
  );
  const home = join(dir, "cli-home");
  const bin = join(dir, "bin", "modular-cli");
  const installedVersion = execFileSync(bin, ["--version"], {
    env: { ...env, MODULAR_CLI_HOME: home },
    encoding: "utf8",
  }).trim();
  const active = (await readFile(join(home, "versions", "current"), "utf8")).trim();
  assert.equal(installedVersion, active);
  const cliManifest = JSON.parse(await readFile(join(root, "packages/cli/package.json"), "utf8"));
  assert.ok(active.startsWith(`${cliManifest.version}-dev.`));
  console.log(`Installed and initialized ${installedVersion} with --ignore-scripts`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
