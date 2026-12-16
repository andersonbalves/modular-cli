"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { hostname } = require("node:os");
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
  const { renderPosixShim, renderWindowsShim, renderProfileBlock, windowsPathCommand, takeLock } =
    await import(pathToFileURL(enginePath).href);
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
        JSON.stringify({ nodeVersion: runtimeInfo.nodeVersion, entry }) + "\n",
      );
      fs.writeFileSync(
        path.join(versionTemp, "version.cmd"),
        `@set "NODE_VER=${runtimeInfo.nodeVersion}"\r\n@set "ENTRY=${entry.replaceAll("%", "%%")}"\r\n`,
      );
      fs.renameSync(versionTemp, versionFinal);
    }
    fs.writeFileSync(path.join(bin, "modular-cli"), renderPosixShim(home), { mode: 0o755 });
    fs.chmodSync(path.join(bin, "modular-cli"), 0o755);
    fs.writeFileSync(path.join(bin, "modular-cli.cmd"), renderWindowsShim(home));
    const tempPointer = path.join(versions, "current.tmp");
    fs.writeFileSync(tempPointer, `${packageInfo.version}\n`);
    fs.renameSync(tempPointer, pointer);
  } finally {
    await lease.value.release();
  }
  const inPath = (process.env.PATH || "")
    .split(path.delimiter)
    .some((part) => path.resolve(part) === bin);
  if (!inPath && !process.stdin.isTTY) {
    if (process.platform === "win32") {
      process.stderr.write(
        `Adicione a CLI ao PATH do usuário no PowerShell:\n${windowsPathCommand(bin, "add")}\n`,
      );
    } else {
      const bash = renderProfileBlock("bash", bin).split("\n")[1];
      const fish = renderProfileBlock("fish", bin).split("\n")[1];
      process.stderr.write(
        `Adicione a CLI ao PATH:\nbash (~/.bashrc): ${bash}\nzsh (~/.zshrc): ${bash}\nfish (~/.config/fish/config.fish): ${fish}\n`,
      );
    }
  }
}

main().catch((error) => {
  process.stderr.write(`[INTERNAL/CLI_HOME_UNAVAILABLE] ${error.message}\n`);
  process.exitCode = 1;
});
