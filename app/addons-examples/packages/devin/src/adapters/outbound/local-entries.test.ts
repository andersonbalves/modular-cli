import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { listLocalEntries } from "./local-entries.js";

const root = mkdtempSync(join(tmpdir(), "devin-entries-"));
for (const dir of ["src", "node_modules/x", ".git"])
  mkdirSync(join(root, dir), { recursive: true });
for (const file of ["README.md", "src/main.ts", "node_modules/x/i.js", ".git/HEAD"]) {
  writeFileSync(join(root, file), "");
}
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("REQ-DEVIN-04 local entries", () => {
  test("lists files and directories breadth first, without .git and node_modules", async () => {
    expect(await listLocalEntries(root, new AbortController().signal)).toEqual([
      { path: "README.md", kind: "file" },
      { path: "src", kind: "dir" },
      { path: "src/main.ts", kind: "file" },
    ]);
  });

  test("stops at the limit; a missing directory is an empty list", async () => {
    expect(await listLocalEntries(root, new AbortController().signal, 2)).toHaveLength(2);
    expect(await listLocalEntries(join(root, "nada"), new AbortController().signal)).toEqual([]);
  });
});
