"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");

const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function start() {
  const home = process.env.MODULAR_CLI_HOME || path.join(os.homedir(), ".modular-cli");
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
    process.stderr.write(
      "[INTERNAL/CLI_HOME_UNAVAILABLE] Nenhuma versão ativa válida foi encontrada.\n",
    );
    process.exitCode = 1;
    return;
  }
  const node =
    process.platform === "win32"
      ? path.join(home, "runtime", metadata.nodeVersion, "node.exe")
      : path.join(home, "runtime", metadata.nodeVersion, "bin", "node");
  const child = childProcess.spawnSync(node, [metadata.entry, ...process.argv.slice(2)], {
    stdio: "inherit",
    env: process.env,
  });
  if (child.error) {
    process.stderr.write(
      "[INTERNAL/CLI_HOME_UNAVAILABLE] Não foi possível iniciar a versão ativa.\n",
    );
    process.exitCode = 1;
  } else if (child.status !== null) {
    process.exitCode = child.status;
  } else {
    process.exitCode = 1;
  }
}

module.exports = { start };
