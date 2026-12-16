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
