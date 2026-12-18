const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateLauncher } = require("../launcher.cjs");

// The fake runtimes below link to the node running this test, so their metadata must name that
// version: a mismatch makes version-guard re-execute itself through the same binary forever.
const RUNTIME = process.versions.node;

test("REQ-RT-01 rejects unsupported OS and CPU with the supported list", () => {
  const error = validateLauncher("26.15.0", "freebsd", "x64");
  assert.equal(error.code, "UNSUPPORTED_PLATFORM");
  assert.match(error.message, /freebsd-x64/);
  assert.match(error.message, /linux-x64/);
  assert.match(error.message, /win32-x64/);
});

test("launcher rejects old Node before bootstrap", () => {
  const error = validateLauncher("16.20.0", "linux", "x64");
  assert.equal(error.code, "LAUNCHER_NODE_TOO_OLD");
  assert.match(error.message, /16.20.0/);
  assert.match(error.message, /18/);
  assert.equal(validateLauncher("26.15.0", "linux", "x64"), null);
});

test("REQ-INSTL-02 delegates to the active runtime with arguments, environment and exit code", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "modular launcher "));
  try {
    fs.mkdirSync(path.join(root, "versions", "0.2.0"), { recursive: true });
    fs.mkdirSync(path.join(root, "runtime", RUNTIME, "bin"), { recursive: true });
    fs.symlinkSync(process.execPath, path.join(root, "runtime", RUNTIME, "bin", "node"));
    fs.mkdirSync(path.join(root, "bin"), { recursive: true });
    fs.copyFileSync(
      path.join(__dirname, "..", "version-guard.cjs"),
      path.join(root, "bin", "version-guard.cjs"),
    );
    const moduleDir = path.join(root, "versions", "0.2.0", "node_modules", "@modular-cli");
    fs.mkdirSync(moduleDir, { recursive: true });
    fs.symlinkSync(path.resolve(__dirname, "../../engine"), path.join(moduleDir, "engine"), "dir");
    const entry = path.join(root, "versions", "0.2.0", "entry.cjs");
    fs.writeFileSync(
      entry,
      "process.stderr.write('delegated error'); process.stdout.write(JSON.stringify({ args: process.argv.slice(2), value: process.env.TEST_VALUE, input: require('node:fs').readFileSync(0, 'utf8') })); process.exitCode = 4;",
    );
    fs.writeFileSync(
      path.join(root, "versions", "0.2.0", "version.json"),
      JSON.stringify({ nodeVersion: RUNTIME, entry }),
    );
    fs.writeFileSync(path.join(root, "versions", "current"), "0.2.0\n");
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, "..", "launcher.cjs"), "first argument", "second"],
      {
        encoding: "utf8",
        input: "forwarded input",
        env: { ...process.env, MODULAR_CLI_HOME: root, TEST_VALUE: "forwarded" },
      },
    );
    assert.equal(result.status, 4, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      args: ["first argument", "second"],
      value: "forwarded",
      input: "forwarded input",
    });
    assert.equal(result.stderr, "delegated error");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("REQ-INSTL-01 first run initializes a home and executes with the bundled runtime", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { spawnSync } = require("node:child_process");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "first modular cli "));
  try {
    const cli = path.join(tmp, "installed", "node_modules", "@modular-cli", "cli");
    const home = path.join(tmp, "home with spaces");
    fs.mkdirSync(path.join(cli, "dist"), { recursive: true });
    for (const file of [
      "launcher.cjs",
      "launcher-bootstrap.cjs",
      "bootstrap-worker.cjs",
      "version-guard.cjs",
    ])
      fs.copyFileSync(path.join(__dirname, "..", file), path.join(cli, file));
    fs.writeFileSync(
      path.join(cli, "package.json"),
      JSON.stringify({
        name: "@modular-cli/cli",
        version: "0.1.0",
        modularCli: { nodeVersion: RUNTIME },
      }),
    );
    fs.writeFileSync(
      path.join(cli, "dist", "bin.js"),
      "process.stdout.write(JSON.stringify(process.argv.slice(2)));",
    );
    const runtime = path.join(cli, "node_modules", "@modular-cli", "runtime-linux-x64");
    fs.mkdirSync(path.join(runtime, "bin"), { recursive: true });
    fs.symlinkSync(process.execPath, path.join(runtime, "bin", "node"));
    fs.writeFileSync(
      path.join(runtime, "package.json"),
      JSON.stringify({ name: "@modular-cli/runtime-linux-x64", version: "0.1.0" }),
    );
    fs.writeFileSync(path.join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: RUNTIME }));
    const engine = path.join(cli, "node_modules", "@modular-cli", "engine");
    fs.mkdirSync(engine, { recursive: true });
    fs.writeFileSync(
      path.join(engine, "package.json"),
      JSON.stringify({ name: "@modular-cli/engine", type: "module", main: "index.mjs" }),
    );
    const engineUrl = require("node:url").pathToFileURL(
      path.resolve(__dirname, "../../engine/dist/index.js"),
    ).href;
    fs.writeFileSync(path.join(engine, "index.mjs"), `export * from ${JSON.stringify(engineUrl)};`);
    const abandonedVersion = path.join(home, "versions", "0.1.0.tmp");
    const abandonedRuntime = path.join(home, "runtime", `${RUNTIME}.tmp`);
    const olderVersion = path.join(home, "versions", "0.0.9.tmp");
    const olderRuntime = path.join(home, "runtime", "25.0.0.tmp");
    fs.mkdirSync(abandonedVersion, { recursive: true });
    fs.mkdirSync(abandonedRuntime, { recursive: true });
    fs.mkdirSync(olderVersion, { recursive: true });
    fs.mkdirSync(olderRuntime, { recursive: true });
    fs.writeFileSync(path.join(abandonedVersion, "partial"), "partial");
    fs.writeFileSync(path.join(abandonedRuntime, "partial"), "partial");
    const result = spawnSync(process.execPath, [path.join(cli, "launcher.cjs"), "--version"], {
      encoding: "utf8",
      env: { ...process.env, MODULAR_CLI_HOME: home },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), ["--version"]);
    assert.match(result.stderr, /bash/);
    assert.match(result.stderr, /zsh/);
    assert.match(result.stderr, /fish/);
    assert.match(result.stderr, /fish_add_path/);
    assert.equal(fs.readFileSync(path.join(home, "versions", "current"), "utf8").trim(), "0.1.0");
    assert.ok(fs.existsSync(path.join(home, "runtime", RUNTIME, "bin", "node")));
    assert.ok(fs.existsSync(path.join(home, "versions", "0.1.0", "version.json")));
    assert.ok(fs.existsSync(path.join(home, "bin", "modular-cli")));
    assert.equal(fs.existsSync(abandonedVersion), false);
    assert.equal(fs.existsSync(abandonedRuntime), false);
    assert.equal(fs.existsSync(olderVersion), false);
    assert.equal(fs.existsSync(olderRuntime), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test(
  "REQ-INSTL-01 interrupted bootstrap restarts without a partial pointer",
  { skip: process.platform !== "linux", timeout: 20000 },
  async () => {
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");
    const { spawn, spawnSync } = require("node:child_process");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "interrupted modular cli "));
    try {
      const cli = path.join(tmp, "installed", "node_modules", "@modular-cli", "cli");
      const home = path.join(tmp, "home");
      fs.mkdirSync(path.join(cli, "dist"), { recursive: true });
      for (const file of [
        "launcher.cjs",
        "launcher-bootstrap.cjs",
        "bootstrap-worker.cjs",
        "version-guard.cjs",
      ])
        fs.copyFileSync(path.join(__dirname, "..", file), path.join(cli, file));
      fs.writeFileSync(
        path.join(cli, "package.json"),
        JSON.stringify({
          name: "@modular-cli/cli",
          version: "0.1.0",
          modularCli: { nodeVersion: RUNTIME },
        }),
      );
      fs.writeFileSync(path.join(cli, "dist", "bin.js"), "process.stdout.write('recovered')");
      fs.writeFileSync(path.join(cli, "dist", "large-fixture"), Buffer.alloc(32 * 1024 * 1024, 7));
      const runtime = path.join(cli, "node_modules", "@modular-cli", "runtime-linux-x64");
      fs.mkdirSync(path.join(runtime, "bin"), { recursive: true });
      fs.symlinkSync(process.execPath, path.join(runtime, "bin", "node"));
      fs.writeFileSync(
        path.join(runtime, "package.json"),
        JSON.stringify({ name: "@modular-cli/runtime-linux-x64", version: "0.1.0" }),
      );
      fs.writeFileSync(
        path.join(runtime, "runtime.json"),
        JSON.stringify({ nodeVersion: RUNTIME }),
      );
      const engine = path.join(cli, "node_modules", "@modular-cli", "engine");
      fs.mkdirSync(engine, { recursive: true });
      fs.writeFileSync(
        path.join(engine, "package.json"),
        JSON.stringify({ name: "@modular-cli/engine", type: "module", main: "index.mjs" }),
      );
      const engineUrl = require("node:url").pathToFileURL(
        path.resolve(__dirname, "../../engine/dist/index.js"),
      ).href;
      fs.writeFileSync(
        path.join(engine, "index.mjs"),
        `export * from ${JSON.stringify(engineUrl)};`,
      );
      const launcher = path.join(cli, "launcher.cjs");
      const env = { ...process.env, MODULAR_CLI_HOME: home };
      const child = spawn(process.execPath, [launcher], { detached: true, stdio: "ignore", env });
      const exit = new Promise((resolve) =>
        child.once("exit", (code, signal) => resolve({ code, signal })),
      );
      const staged = path.join(home, "versions", "0.1.0.tmp");
      for (
        let attempt = 0;
        attempt < 10000 && !fs.existsSync(staged) && child.exitCode === null;
        attempt++
      )
        await new Promise((resolve) => setTimeout(resolve, 1));
      assert.ok(fs.existsSync(staged), "bootstrap did not reach the staged version");
      process.kill(-child.pid, "SIGKILL");
      await exit;
      assert.equal(fs.existsSync(path.join(home, "versions", "current")), false);
      const restarted = spawnSync(process.execPath, [launcher], {
        encoding: "utf8",
        env,
        timeout: 15000,
      });
      assert.equal(restarted.status, 0, restarted.stderr);
      assert.equal(restarted.stdout, "recovered");
      assert.equal(fs.readFileSync(path.join(home, "versions", "current"), "utf8").trim(), "0.1.0");
      assert.equal(fs.existsSync(staged), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  },
);

test(
  "REQ-UPD-02 running version holds a lease even if its launcher exits",
  { skip: process.platform !== "linux", timeout: 10000 },
  async () => {
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");
    const { spawn } = require("node:child_process");
    const { pathToFileURL } = require("node:url");
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "modular-version-lease-"));
    let launcher;
    let guardPid;
    try {
      const versionDir = path.join(root, "versions", "0.2.0");
      const runtimeDir = path.join(root, "runtime", RUNTIME, "bin");
      fs.mkdirSync(runtimeDir, { recursive: true });
      fs.mkdirSync(path.join(root, "bin"), { recursive: true });
      fs.mkdirSync(path.join(versionDir, "node_modules", "@modular-cli"), { recursive: true });
      fs.symlinkSync(process.execPath, path.join(runtimeDir, "node"));
      fs.symlinkSync(
        path.resolve(__dirname, "../../engine"),
        path.join(versionDir, "node_modules", "@modular-cli", "engine"),
        "dir",
      );
      fs.copyFileSync(
        path.join(__dirname, "..", "version-guard.cjs"),
        path.join(root, "bin", "version-guard.cjs"),
      );
      const ready = path.join(root, "running");
      const entry = path.join(versionDir, "entry.mjs");
      fs.writeFileSync(
        entry,
        `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(ready)}, String(process.pid)); await new Promise(() => setInterval(() => {}, 1000));`,
      );
      fs.writeFileSync(
        path.join(versionDir, "version.json"),
        JSON.stringify({ nodeVersion: RUNTIME, entry }),
      );
      fs.writeFileSync(path.join(root, "versions", "current"), "0.2.0\n");
      launcher = spawn(process.execPath, [path.join(__dirname, "..", "launcher.cjs")], {
        stdio: "ignore",
        env: { ...process.env, MODULAR_CLI_HOME: root },
      });
      const launcherExit = new Promise((resolve) => launcher.once("exit", resolve));
      for (let i = 0; i < 3000 && !fs.existsSync(ready); i++)
        await new Promise((resolve) => setTimeout(resolve, 2));
      assert.ok(fs.existsSync(ready), "CLI did not start");
      guardPid = Number(fs.readFileSync(ready, "utf8"));
      const { takeLock } = await import(
        pathToFileURL(path.resolve(__dirname, "../../engine/dist/index.js")).href
      );
      const lockPath = path.join(root, "locks", "version-0.2.0.lease");
      const info = {
        pid: process.pid,
        hostname: os.hostname(),
        startedAt: new Date().toISOString(),
        command: "collect",
      };
      assert.equal((await takeLock(lockPath, info)).isErr(), true);
      launcher.kill("SIGKILL");
      await launcherExit;
      assert.equal((await takeLock(lockPath, info)).isErr(), true);
      process.kill(guardPid, "SIGKILL");
      guardPid = undefined;
      let acquired;
      for (let i = 0; i < 100; i++) {
        acquired = await takeLock(lockPath, info);
        if (acquired.isOk()) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.equal(acquired.isOk(), true);
      await acquired.value.release();
    } finally {
      if (guardPid) {
        try {
          process.kill(guardPid, "SIGKILL");
        } catch {}
      }
      if (launcher && launcher.exitCode === null && launcher.signalCode === null)
        launcher.kill("SIGKILL");
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
);

test("REQ-DIAG-01 a read-only query neither bootstraps a home nor leaves a lease", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { spawnSync } = require("node:child_process");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "modular query "));
  const print = "process.stdout.write(JSON.stringify(process.argv.slice(2)));";
  try {
    const cli = path.join(tmp, "cli");
    fs.mkdirSync(path.join(cli, "dist"), { recursive: true });
    for (const file of ["launcher.cjs", "launcher-bootstrap.cjs"])
      fs.copyFileSync(path.join(__dirname, "..", file), path.join(cli, file));
    fs.writeFileSync(path.join(cli, "dist", "bin.js"), print);
    const runtime = path.join(cli, "node_modules", "@modular-cli", "runtime-linux-x64");
    fs.mkdirSync(path.join(runtime, "bin"), { recursive: true });
    fs.symlinkSync(process.execPath, path.join(runtime, "bin", "node"));
    fs.writeFileSync(path.join(runtime, "package.json"), "{}");
    const invoke = (home, args) =>
      spawnSync(process.execPath, [path.join(cli, "launcher.cjs"), ...args], {
        encoding: "utf8",
        env: { ...process.env, MODULAR_CLI_HOME: home },
      });

    const absent = path.join(tmp, "absent");
    const args = ["--json", "--theme", "light", "self", "doctor"];
    const first = invoke(absent, args);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(JSON.parse(first.stdout), args);
    assert.equal(fs.existsSync(absent), false);

    const home = path.join(tmp, "home");
    fs.mkdirSync(path.join(home, "versions", "0.2.0"), { recursive: true });
    fs.mkdirSync(path.join(home, "runtime", RUNTIME, "bin"), { recursive: true });
    fs.symlinkSync(process.execPath, path.join(home, "runtime", RUNTIME, "bin", "node"));
    fs.mkdirSync(path.join(home, "bin"));
    fs.copyFileSync(
      path.join(__dirname, "..", "version-guard.cjs"),
      path.join(home, "bin", "version-guard.cjs"),
    );
    const entry = path.join(home, "versions", "0.2.0", "entry.cjs");
    fs.writeFileSync(entry, print);
    fs.writeFileSync(
      path.join(home, "versions", "0.2.0", "version.json"),
      JSON.stringify({ nodeVersion: RUNTIME, entry }),
    );
    fs.writeFileSync(path.join(home, "versions", "current"), "0.2.0\n");
    const installed = invoke(home, ["self", "commands"]);
    assert.equal(installed.status, 0, installed.stderr);
    assert.deepEqual(JSON.parse(installed.stdout), ["self", "commands"]);
    assert.equal(fs.existsSync(path.join(home, "locks")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
