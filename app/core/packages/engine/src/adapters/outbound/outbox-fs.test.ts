import { mkdtemp, readdir, readFile, rm, stat, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createFsOutbox } from "./outbox-fs.js";

const roots: string[] = [];
const tempRoot = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), "outbox-"));
  roots.push(root);
  return root;
};
afterEach(async () => {
  for (const root of roots.splice(0)) {
    await chmod(root, 0o755).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

describe("REQ-TEL-01 filesystem outbox", () => {
  test("write creates the directory and leaves a complete, private file and no temporary file", async () => {
    const dir = join(await tempRoot(), "outbox");
    const outbox = createFsOutbox(dir);
    const result = await outbox.write("0000000000001-1.jsonl", '{"a":1}\n');
    expect(result.isOk()).toBe(true);
    expect(await readdir(dir)).toEqual(["0000000000001-1.jsonl"]);
    expect(await readFile(join(dir, "0000000000001-1.jsonl"), "utf8")).toBe('{"a":1}\n');
    expect((await stat(join(dir, "0000000000001-1.jsonl"))).mode & 0o777).toBe(0o600);
  });

  test("list returns sizes of finished files only", async () => {
    const dir = await tempRoot();
    await writeFile(join(dir, "b.jsonl"), "12345");
    await writeFile(join(dir, "a.jsonl"), "12");
    await writeFile(join(dir, "a.jsonl.tmp-1-abcd"), "pending");
    const listed = await createFsOutbox(dir).list();
    expect([...listed._unsafeUnwrap()].sort((x, y) => x.name.localeCompare(y.name))).toEqual([
      { name: "a.jsonl", size: 2 },
      { name: "b.jsonl", size: 5 },
    ]);
  });

  test("list of a directory that does not exist is empty", async () => {
    const outbox = createFsOutbox(join(await tempRoot(), "missing"));
    expect((await outbox.list())._unsafeUnwrap()).toEqual([]);
  });

  test("remove deletes a file and tolerates a missing one", async () => {
    const dir = await tempRoot();
    await writeFile(join(dir, "a.jsonl"), "x");
    const outbox = createFsOutbox(dir);
    expect((await outbox.remove("a.jsonl")).isOk()).toBe(true);
    expect((await outbox.remove("a.jsonl")).isOk()).toBe(true);
    expect(await readdir(dir)).toEqual([]);
  });

  test.skipIf(process.getuid?.() === 0)(
    "write into an unwritable directory is an error value",
    async () => {
      const dir = await tempRoot();
      await chmod(dir, 0o500);
      const result = await createFsOutbox(dir).write("a.jsonl", "x");
      expect(result.isErr()).toBe(true);
    },
  );
});
