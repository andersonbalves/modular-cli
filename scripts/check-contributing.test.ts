// REQ-DEV-16: the repository has a contributor guide that requires OpenSpec and is reachable from the README.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const GOOD_GUIDE = "# Como contribuir\n\nToda mudança de comportamento passa por uma change do OpenSpec. Veja o [AGENTS.md](AGENTS.md).\n";
const GOOD_README = "# modular-cli\n\nVeja [como contribuir](CONTRIBUTING.md).\n";

const run = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "contributing-"));
  roots.push(root);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "check-contributing.ts"), "--repo", root],
    { encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

describe("REQ-DEV-16 contributor guide", () => {
  test("passes with a guide that names OpenSpec and links AGENTS.md, linked from the README", () => {
    assert.equal(run({ "CONTRIBUTING.md": GOOD_GUIDE, "README.md": GOOD_README }).status, 0);
  });

  test("fails when CONTRIBUTING.md is missing", () => {
    const result = run({ "README.md": GOOD_README });
    assert.equal(result.status, 1);
    assert.match(result.output, /CONTRIBUTING\.md is missing/);
  });

  test("fails when the README does not link the guide", () => {
    const result = run({ "CONTRIBUTING.md": GOOD_GUIDE, "README.md": "# modular-cli\n" });
    assert.equal(result.status, 1);
    assert.match(result.output, /README\.md does not link CONTRIBUTING\.md/);
  });

  test("fails when the guide does not require OpenSpec or link AGENTS.md", () => {
    const result = run({ "CONTRIBUTING.md": "# Como contribuir\n", "README.md": GOOD_README });
    assert.equal(result.status, 1);
    assert.match(result.output, /does not mention OpenSpec/);
    assert.match(result.output, /does not link AGENTS\.md/);
  });
});
