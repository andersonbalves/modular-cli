const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateLauncher } = require("../launcher.cjs");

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
    fs.mkdirSync(path.join(root, "runtime", "26.15.0", "bin"), { recursive: true });
    fs.symlinkSync(process.execPath, path.join(root, "runtime", "26.15.0", "bin", "node"));
    const entry = path.join(root, "versions", "0.2.0", "entry.cjs");
    fs.writeFileSync(
      entry,
      "process.stdout.write(JSON.stringify({ args: process.argv.slice(2), value: process.env.TEST_VALUE })); process.exitCode = 4;",
    );
    fs.writeFileSync(
      path.join(root, "versions", "0.2.0", "version.json"),
      JSON.stringify({ nodeVersion: "26.15.0", entry }),
    );
    fs.writeFileSync(path.join(root, "versions", "current"), "0.2.0\n");
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, "..", "launcher.cjs"), "first argument", "second"],
      {
        encoding: "utf8",
        env: { ...process.env, MODULAR_CLI_HOME: root, TEST_VALUE: "forwarded" },
      },
    );
    assert.equal(result.status, 4, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      args: ["first argument", "second"],
      value: "forwarded",
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
