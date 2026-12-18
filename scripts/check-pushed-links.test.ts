// REQ-GATE-19: the root pre-push re-check calls every project's own check against HEAD.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

// A stand-in for a project's check: fails when the project holds a file named BAD, and records its arguments.
const FAKE = `import { existsSync } from "node:fs";
console.log("ARGS " + process.argv.slice(2).join(" "));
if (existsSync("BAD")) { console.error("error project-ref: pnpm-workspace.yaml → @modular-cli/sdk"); process.exitCode = 1; }
`;

const run = (projects: Record<string, boolean>, args: string[] = []) => {
  const root = mkdtempSync(join(tmpdir(), "pushed-links-"));
  roots.push(root);
  for (const [project, bad] of Object.entries(projects)) {
    const script = join(root, project, "scripts", "check-project-refs.ts");
    mkdirSync(dirname(script), { recursive: true });
    writeFileSync(script, FAKE);
    if (bad) writeFileSync(join(root, project, "BAD"), "");
  }
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "check-pushed-links.ts"), "--repo", root, ...args],
    { encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

describe("REQ-GATE-19 root pre-push re-check", () => {
  test("passes when every project passes, checking HEAD in each", () => {
    const result = run({ "app/api": false, "app/core": false, "app/addons-examples": false });
    assert.equal(result.status, 0);
  });

  test("blocks and names the project and the dependency when one project has a link", () => {
    const result = run({ "app/api": false, "app/core": true, "app/addons-examples": false });
    assert.equal(result.status, 1);
    assert.match(result.output, /app\/core: a development link/);
    assert.match(result.output, /@modular-cli\/sdk/);
    assert.doesNotMatch(result.output, /app\/api:/);
  });

  test("skips projects that are not in this repository", () => {
    assert.equal(run({ "app/core": false }).status, 0);
  });

  test("checks the commit being pushed, not the working tree", () => {
    const result = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "check-pushed-links.ts"), "--repo", join(import.meta.dirname, ".."), "app/core"],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  });
});
