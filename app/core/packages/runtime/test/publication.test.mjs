import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const core = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const internal = [
  "engine",
  "module-api",
  "addon-manager",
  "auth-manager",
  "config-manager",
  "self-manager",
];
const platforms = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"];

test("REQ-RT-01 fixed versions and published CLI tarball", async () => {
  const cliDir = join(core, "packages/cli");
  const cli = JSON.parse(await readFile(join(cliDir, "package.json")));
  for (const name of internal) {
    const folder = ["engine", "module-api"].includes(name)
      ? `packages/${name}`
      : `packages/modules/${name}`;
    const pkg = JSON.parse(await readFile(join(core, folder, "package.json")));
    assert.equal(pkg.version, cli.version, `${pkg.name} version differs from the CLI`);
  }
  for (const platform of platforms)
    assert.equal(cli.optionalDependencies?.[`@modular-cli/runtime-${platform}`], cli.version);
  const dir = await mkdtemp(join(tmpdir(), "cli-package-"));
  try {
    execFileSync("pnpm", ["pack", "--pack-destination", dir], { cwd: cliDir, stdio: "ignore" });
    const archive = join(dir, `modular-cli-cli-${cli.version}.tgz`);
    const published = JSON.parse(
      execFileSync("tar", ["-xOzf", archive, "package/package.json"], { encoding: "utf8" }),
    );
    for (const name of internal)
      assert.equal(published.dependencies[`@modular-cli/${name}`], cli.version);
    for (const platform of platforms)
      assert.equal(published.optionalDependencies[`@modular-cli/runtime-${platform}`], cli.version);
    const entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).split("\n");
    assert.ok(!entries.some((entry) => entry.startsWith("package/dev/")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
