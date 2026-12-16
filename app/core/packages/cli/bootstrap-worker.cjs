"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { hostname, homedir } = require("node:os");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

async function main() {
  const [home, runtimeDir, cliDir] = process.argv.slice(2);
  const packageInfo = JSON.parse(fs.readFileSync(path.join(cliDir, "package.json"), "utf8"));
  const runtimeInfo = JSON.parse(fs.readFileSync(path.join(runtimeDir, "runtime.json"), "utf8"));
  if (
    !versionPattern.test(packageInfo.version) ||
    !versionPattern.test(runtimeInfo.nodeVersion) ||
    runtimeInfo.nodeVersion !== packageInfo.modularCli.nodeVersion
  )
    throw new Error("Runtime Node version does not match CLI");
  const requireFromCli = createRequire(path.join(cliDir, "package.json"));
  const enginePath = requireFromCli.resolve("@modular-cli/engine");
  const {
    renderPosixShim,
    renderWindowsShim,
    windowsPathCommand,
    takeLock,
    configurePath,
    readProfileFile,
    writeProfileFile,
  } = await import(pathToFileURL(enginePath).href);
  const locks = path.join(home, "locks");
  const versions = path.join(home, "versions");
  const runtimes = path.join(home, "runtime");
  const bin = path.join(home, "bin");
  for (const dir of [locks, versions, runtimes, bin]) fs.mkdirSync(dir, { recursive: true });
  const lease = await takeLock(path.join(locks, "self-update.lock"), {
    pid: process.pid,
    hostname: hostname(),
    startedAt: new Date().toISOString(),
    command: "bootstrap",
  });
  if (lease.isErr()) {
    const error = lease.error;
    process.stderr.write(`[${error.category}/${error.code}] ${error.message}\n`);
    process.exitCode = error.category === "CONFLICT" ? 5 : 1;
    return;
  }
  try {
    const pointer = path.join(versions, "current");
    try {
      const active = fs.readFileSync(pointer, "utf8").trim();
      if (versionPattern.test(active)) {
        const activeInfo = JSON.parse(
          fs.readFileSync(path.join(versions, active, "version.json"), "utf8"),
        );
        if (versionPattern.test(activeInfo.nodeVersion) && typeof activeInfo.entry === "string")
          return;
      }
    } catch {
      /* Recover missing or incomplete bootstrap under the lock. */
    }

    for (const directory of [versions, runtimes]) {
      for (const name of fs.readdirSync(directory)) {
        if (name.endsWith(".tmp") && versionPattern.test(name.slice(0, -4))) {
          fs.rmSync(path.join(directory, name), { recursive: true, force: true });
        }
      }
    }
    const runtimeFinal = path.join(runtimes, runtimeInfo.nodeVersion);
    const runtimeTemp = `${runtimeFinal}.tmp`;
    const versionFinal = path.join(versions, packageInfo.version);
    const versionTemp = `${versionFinal}.tmp`;
    fs.rmSync(runtimeTemp, { recursive: true, force: true });
    fs.rmSync(versionTemp, { recursive: true, force: true });
    if (!fs.existsSync(runtimeFinal)) {
      fs.cpSync(runtimeDir, runtimeTemp, { recursive: true, dereference: true });
      fs.renameSync(runtimeTemp, runtimeFinal);
    }
    if (!fs.existsSync(versionFinal)) {
      const dest = path.join(versionTemp, "node_modules", "@modular-cli", "cli");
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(cliDir, dest, { recursive: true, dereference: true });
      const entry = path.join(
        versionFinal,
        "node_modules",
        "@modular-cli",
        "cli",
        "dist",
        "bin.js",
      );
      fs.writeFileSync(
        path.join(versionTemp, "version.json"),
        JSON.stringify({
          nodeVersion: runtimeInfo.nodeVersion,
          entry,
          channel: packageInfo.modularCli.channel === "dev" ? "dev" : "latest",
        }) + "\n",
      );
      fs.writeFileSync(
        path.join(versionTemp, "version.cmd"),
        `@set "NODE_VER=${runtimeInfo.nodeVersion}"\r\n@set "ENTRY=${entry.replaceAll("%", "%%")}"\r\n`,
      );
      fs.renameSync(versionTemp, versionFinal);
    }
    fs.copyFileSync(path.join(cliDir, "version-guard.cjs"), path.join(bin, "version-guard.cjs"));
    fs.writeFileSync(path.join(bin, "modular-cli"), renderPosixShim(home), { mode: 0o755 });
    fs.chmodSync(path.join(bin, "modular-cli"), 0o755);
    fs.writeFileSync(path.join(bin, "modular-cli.cmd"), renderWindowsShim(home));
    const tempPointer = path.join(versions, "current.tmp");
    fs.writeFileSync(tempPointer, `${packageInfo.version}\n`);
    fs.renameSync(tempPointer, pointer);
  } finally {
    await lease.value.release();
  }
  await configurePath({
    home: homedir(),
    bin,
    platform: process.platform,
    envPath: process.env.PATH || "",
    shell: process.env.SHELL || "",
    tty: process.stdin.isTTY === true && process.stderr.isTTY === true,
    readProfile: readProfileFile,
    writeProfile: writeProfileFile,
    readWindowsPath: async () => {
      const result = await promisify(execFile)("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "[Environment]::GetEnvironmentVariable('Path', 'User')",
      ]);
      return result.stdout.trim();
    },
    addWindowsPath: async (binPath) => {
      await promisify(execFile)("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        windowsPathCommand(binPath, "add"),
      ]);
    },
    ask: async (binPath) => {
      const { askPathConsent } = await import(
        pathToFileURL(path.join(cliDir, "dist", "tui", "path-consent", "launch-path-consent.js"))
          .href
      );
      return askPathConsent(binPath);
    },
    stderr: (text) => process.stderr.write(text),
  });
}

main().catch((error) => {
  process.stderr.write(`[INTERNAL/CLI_HOME_UNAVAILABLE] ${error.message}\n`);
  process.exitCode = 1;
});
