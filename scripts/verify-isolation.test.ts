// REQ-DEV-02: the isolation check proves the committed state, so it refuses with a development link active.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

// The script locates the repository from its own path, so it runs from a copy inside a scratch one.
const run = (linked: boolean) => {
  const root = mkdtempSync(join(tmpdir(), "isolation-"));
  roots.push(root);
  mkdirSync(join(root, "scripts"), { recursive: true });
  copyFileSync(join(import.meta.dirname, "verify-isolation.sh"), join(root, "scripts", "verify-isolation.sh"));
  if (linked) {
    mkdirSync(join(root, ".user"), { recursive: true });
    writeFileSync(join(root, ".user", "dev-link.json"), "{}");
  }
  const result = spawnSync("bash", [join(root, "scripts", "verify-isolation.sh"), "missing-project"], {
    encoding: "utf8",
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

describe("REQ-DEV-02 isolation check and development links", () => {
  test("refuses with a link active, before copying anything, and names the way out", () => {
    const result = run(true);
    assert.equal(result.status, 1);
    assert.match(result.output, /development links are active/u);
    assert.match(result.output, /task dev:unlink/u);
    assert.doesNotMatch(result.output, /copying to an empty location/u);
  });

  test("goes on to the checks once unlinked", () => {
    const result = run(false);
    assert.doesNotMatch(result.output, /development links are active/u);
    assert.match(result.output, /missing-project: copying to an empty location/u);
  });
});
