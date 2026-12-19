import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AGG_INSTALL_PAGE, aggVersion, convertCast } from "./agg.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agg-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const fakeAgg = async (body: string) => {
  const file = join(root, "agg");
  await writeFile(file, `#!/usr/bin/env node\n${body}\n`);
  await chmod(file, 0o755);
  return file;
};
const run = (command: string) =>
  convertCast({
    command,
    cast: join(root, "a.cast"),
    gif: join(root, "a.gif"),
    signal: new AbortController().signal,
  });

describe("aggVersion", () => {
  it("reads the version the converter reports", async () => {
    const command = await fakeAgg('console.log("agg 1.9.0")');
    expect((await aggVersion(command))._unsafeUnwrap()).toBe("1.9.0");
  });

  it("is a converter-missing error that names agg and its installation page when it cannot run", async () => {
    const error = (await aggVersion(join(root, "absent")))._unsafeUnwrapErr();
    expect(error.kind).toBe("converter-missing");
    expect(error.message).toContain("agg");
    expect(error.message).toContain(AGG_INSTALL_PAGE);
  });
});

describe("convertCast", () => {
  it("passes the loop-forever format flags and the cast and gif paths, and produces the file", async () => {
    const command = await fakeAgg(
      'const a = process.argv.slice(2); require("node:fs").writeFileSync(a.at(-1), a.join(" "));',
    );
    expect((await run(command)).isOk()).toBe(true);
    const args = await readFile(join(root, "a.gif"), "utf8");
    expect(args).toContain("--idle-time-limit 1.5");
    expect(args).toContain("--last-frame-duration 2");
    expect(args).toContain("--fps-cap 15");
    expect(args).not.toContain("--no-loop");
    expect(args).toMatch(/a\.cast a\.gif$|a\.cast .*a\.gif$/);
  });

  it("reports a failed conversion with bounded stderr and without secrets", async () => {
    const command = await fakeAgg(
      'process.stderr.write("TOKEN=hunter2hunter2 " + "x".repeat(5000)); process.exit(3);',
    );
    const error = (await run(command))._unsafeUnwrapErr();
    expect(error.kind).toBe("conversion-failed");
    expect(error.message.length).toBeLessThan(1500);
    expect(error.message).not.toContain("hunter2");
  });
});
