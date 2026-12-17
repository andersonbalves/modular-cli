"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");

const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** `self doctor|commands|describe`: they must leave the CLI home as they found it. */
function isReadOnlyQuery(args) {
  const rest = args.filter(
    (arg, index) =>
      !["--json", "--no-tui", "--simulate-tui", "--verbose", "--debug-telemetry"].includes(arg) &&
      arg !== "--theme" &&
      args[index - 1] !== "--theme" &&
      !arg.startsWith("--theme="),
  );
  return (
    rest[0] === "self" &&
    ["doctor", "commands", "describe"].includes(rest[1]) &&
    !rest.includes("--help") &&
    !rest.includes("-h")
  );
}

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
    if (isReadOnlyQuery(process.argv.slice(2))) {
      // Answered by the installed package itself: bootstrapping would create the home.
      const query = childProcess.spawnSync(
        bundledNode,
        [path.join(__dirname, "dist", "bin.js"), ...process.argv.slice(2)],
        { stdio: "inherit", env: process.env },
      );
      process.exitCode = query.status ?? 1;
      return;
    }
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
  // The marker lives outside the CLI home: a command such as `self uninstall --purge` may remove
  // the home while it runs, and a missing marker would make the launcher retry the command.
  const markerDir = fs.mkdtempSync(path.join(os.tmpdir(), "modular-cli-launch-"));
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

module.exports = { start, isReadOnlyQuery };
