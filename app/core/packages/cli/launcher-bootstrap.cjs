"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");

const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function start(attempt = 0) {
  const home = path.resolve(
    process.env.MODULAR_CLI_HOME || path.join(os.homedir(), ".modular-cli"),
  );
  let version;
  let metadata;
  try {
    version = fs.readFileSync(path.join(home, "versions", "current"), "utf8").trim();
    if (!versionPattern.test(version)) throw new Error("invalid version");
    metadata = JSON.parse(
      fs.readFileSync(path.join(home, "versions", version, "version.json"), "utf8"),
    );
    if (!versionPattern.test(metadata.nodeVersion) || typeof metadata.entry !== "string")
      throw new Error("invalid metadata");
  } catch {
    if (attempt > 0) {
      process.stderr.write(
        "[INTERNAL/CLI_HOME_UNAVAILABLE] Nenhuma versão ativa válida foi encontrada.\n",
      );
      process.exitCode = 1;
      return;
    }
    const packageName = `@modular-cli/runtime-${process.platform}-${process.arch}`;
    let runtimeDir;
    try {
      runtimeDir = path.dirname(require.resolve(`${packageName}/package.json`));
    } catch {
      process.stderr.write(
        `[INTERNAL/UNSUPPORTED_PLATFORM] Runtime ${packageName} indisponível.\n`,
      );
      process.exitCode = 1;
      return;
    }
    const bundledNode =
      process.platform === "win32"
        ? path.join(runtimeDir, "node.exe")
        : path.join(runtimeDir, "bin", "node");
    const bootstrap = childProcess.spawnSync(
      bundledNode,
      [path.join(__dirname, "bootstrap-worker.cjs"), home, runtimeDir, __dirname],
      { stdio: "inherit", env: process.env },
    );
    if (bootstrap.status !== 0) {
      process.exitCode = bootstrap.status || 1;
      return;
    }
    return start(attempt + 1);
  }
  const node =
    process.platform === "win32"
      ? path.join(home, "runtime", metadata.nodeVersion, "node.exe")
      : path.join(home, "runtime", metadata.nodeVersion, "bin", "node");
  const locks = path.join(home, "locks");
  fs.mkdirSync(locks, { recursive: true });
  const markerDir = fs.mkdtempSync(path.join(locks, "launch-"));
  const marker = path.join(markerDir, "started");
  try {
    const child = childProcess.spawnSync(
      node,
      [path.join(home, "bin", "version-guard.cjs"), home, marker, ...process.argv.slice(2)],
      { stdio: "inherit", env: process.env },
    );
    if (fs.existsSync(marker)) {
      process.exitCode = child.status ?? 1;
      return;
    }
    if (attempt < 5) return start(attempt + 1);
    process.stderr.write(
      "[INTERNAL/CLI_HOME_UNAVAILABLE] Não foi possível iniciar a versão ativa.\n",
    );
    process.exitCode = 1;
  } finally {
    fs.rmSync(markerDir, { recursive: true, force: true });
  }
}

module.exports = { start };
