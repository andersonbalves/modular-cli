import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generatePackages } from "../build-runtimes.mjs";

const targets = [
  ["linux", "x64"],
  ["linux", "arm64"],
  ["darwin", "arm64"],
  ["darwin", "x64"],
  ["win32", "x64"],
];

test("REQ-RT-01/03 packages contain the selected runtime and metadata on every platform", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "runtime-packages-"));
  try {
    const archives = [];
    for (const [os, cpu] of targets) {
      const windows = os === "win32";
      const upstream = windows ? "win" : os;
      const prefix = `node-v26.15.0-${upstream}-${cpu}`;
      const root = join(tmp, prefix);
      const npmDir = windows ? "node_modules/npm" : "lib/node_modules/npm";
      await mkdir(join(root, npmDir, "bin"), { recursive: true });
      if (!windows) await mkdir(join(root, "bin"));
      await writeFile(join(root, windows ? "node.exe" : "bin/node"), "node fixture");
      await writeFile(
        join(root, npmDir, "package.json"),
        JSON.stringify({ name: "npm", version: "12.3.0" }),
      );
      await writeFile(join(root, npmDir, "bin/npm-cli.js"), "npm fixture");
      await writeFile(join(root, "LICENSE"), "license fixture");
      await writeFile(join(root, "excluded.txt"), "must not ship");
      const name = `${prefix}.${windows ? "zip" : "tar.xz"}`;
      const path = join(tmp, name);
      if (windows) execFileSync("zip", ["-qr", path, prefix], { cwd: tmp });
      else execFileSync("tar", ["-cJf", path, prefix], { cwd: tmp });
      archives.push({ name, path, checksum: "a".repeat(64) });
    }
    const output = join(tmp, "out");
    await generatePackages({ archives, nodeVersion: "26.15.0", cliVersion: "0.1.0", output });
    assert.deepEqual(
      (await readdir(output)).sort(),
      targets.map(([os, cpu]) => `runtime-${os}-${cpu}`).sort(),
    );
    for (const [os, cpu] of targets) {
      const dir = join(output, `runtime-${os}-${cpu}`);
      const pkg = JSON.parse(await readFile(join(dir, "package.json")));
      const metadata = JSON.parse(await readFile(join(dir, "runtime.json")));
      assert.equal(pkg.name, `@modular-cli/runtime-${os}-${cpu}`);
      assert.equal(pkg.version, "0.1.0");
      assert.deepEqual(pkg.os, [os]);
      assert.deepEqual(pkg.cpu, [cpu]);
      assert.equal(metadata.nodeVersion, "26.15.0");
      assert.equal(metadata.npmVersion, "12.3.0");
      assert.equal(metadata.platform, `${os}-${cpu}`);
      assert.equal(metadata.sourceChecksum, "a".repeat(64));
      const result = JSON.parse(
        execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", tmp], {
          cwd: dir,
          encoding: "utf8",
        }),
      );
      const files = result[0].files.map((file) => file.path).sort();
      assert.deepEqual(
        files,
        (os === "win32"
          ? [
              "LICENSE",
              "node.exe",
              "node_modules/npm/bin/npm-cli.js",
              "node_modules/npm/package.json",
              "package.json",
              "runtime.json",
            ]
          : [
              "LICENSE",
              "bin/node",
              "lib/node_modules/npm/bin/npm-cli.js",
              "lib/node_modules/npm/package.json",
              "package.json",
              "runtime.json",
            ]
        ).sort(),
      );
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
