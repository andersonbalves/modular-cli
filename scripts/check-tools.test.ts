// REQ-DEV-15: `agg` is an optional tool; its absence is reported but never blocks `task setup`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const run = (withAgg: boolean) => {
  const bin = mkdtempSync(join(tmpdir(), "tools-"));
  roots.push(bin);
  symlinkSync(process.execPath, join(bin, "node"));
  const fake = (name: string, output: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "${output}"\n`);
    chmodSync(join(bin, name), 0o755);
  };
  fake("pnpm", "99.0.0");
  fake("task", "99.0.0");
  fake("prek", "99.0.0");
  fake("docker", "Docker version 99.0.0");
  if (withAgg) fake("agg", "agg 1.9.0");
  const result = spawnSync(process.execPath, [join(import.meta.dirname, "check-tools.mjs")], {
    encoding: "utf8",
    env: { PATH: bin },
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

describe("REQ-DEV-15 optional tools", () => {
  test("passes without agg and says which task needs it and where to install it", () => {
    const result = run(false);
    assert.equal(result.status, 0);
    assert.match(result.output, /tools: ok/);
    assert.match(result.output, /agg/);
    assert.match(result.output, /docs:gifs/);
    assert.match(result.output, /github\.com\/asciinema\/agg/);
  });

  test("is silent about agg when it is installed", () => {
    const result = run(true);
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.output, /not found/);
  });
});
