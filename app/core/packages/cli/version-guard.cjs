"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const { hostname } = require("node:os");
const validVersion =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
// `self doctor|commands|describe` leave the home as they found it, so they take no lease.
const isReadOnlyQuery = (args) => {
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
};
const pause = () => new Promise((resolve) => setTimeout(resolve, 10));

async function run() {
  const [home, marker, ...args] = process.argv.slice(2);
  const pointer = path.join(home, "versions", "current");
  for (let attempt = 0; attempt < 50; attempt++) {
    let version;
    try {
      version = fs.readFileSync(pointer, "utf8").trim();
      if (!validVersion.test(version)) throw new Error("invalid current version");
      const metadata = JSON.parse(
        fs.readFileSync(path.join(home, "versions", version, "version.json"), "utf8"),
      );
      if (!validVersion.test(metadata.nodeVersion) || typeof metadata.entry !== "string")
        throw new Error("invalid version metadata");
      if (metadata.nodeVersion !== process.versions.node) {
        const node =
          process.platform === "win32"
            ? path.join(home, "runtime", metadata.nodeVersion, "node.exe")
            : path.join(home, "runtime", metadata.nodeVersion, "bin", "node");
        const child = spawnSync(node, [__filename, home, marker, ...args], {
          stdio: "inherit",
          env: process.env,
        });
        if (!child.error && fs.existsSync(marker)) {
          process.exitCode = child.status ?? 1;
          return;
        }
        await pause();
        continue;
      }
      if (isReadOnlyQuery(args)) {
        fs.writeFileSync(marker, "started");
        process.env.MODULAR_CLI_HOME = home;
        process.argv = [process.execPath, metadata.entry, ...args];
        await import(pathToFileURL(metadata.entry).href);
        return;
      }
      const requireFromEntry = createRequire(metadata.entry);
      const engine = await import(
        pathToFileURL(requireFromEntry.resolve("@modular-cli/engine")).href
      );
      const lease = await engine.takeLock(
        path.join(home, "locks", `version-${version}.lease`),
        {
          pid: process.pid,
          hostname: hostname(),
          startedAt: new Date().toISOString(),
          command: "run",
        },
        { shared: true },
      );
      if (lease.isErr()) {
        await pause();
        continue;
      }
      try {
        if (fs.readFileSync(pointer, "utf8").trim() !== version) continue;
        fs.writeFileSync(marker, "started");
        process.env.MODULAR_CLI_HOME = home;
        process.argv = [process.execPath, metadata.entry, ...args];
        await import(pathToFileURL(metadata.entry).href);
        return;
      } finally {
        await lease.value.release();
      }
    } catch (error) {
      try {
        if (version && fs.readFileSync(pointer, "utf8").trim() !== version) {
          await pause();
          continue;
        }
      } catch {
        /* Report unavailable home below. */
      }
      throw error;
    }
  }
  throw new Error("A versão ativa mudou repetidamente durante a inicialização.");
}
module.exports = { isReadOnlyQuery };

if (require.main === module) {
  run().catch((error) => {
    process.stderr.write(`[INTERNAL/CLI_HOME_UNAVAILABLE] ${error.message}\n`);
    process.exitCode = 1;
  });
}
