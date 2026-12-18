import { spawn, type ChildProcess } from "node:child_process";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createFsCliHome } from "../src/adapters/outbound/filesystem/fs-cli-home.js";
import {
  removeStaleTemps,
  tempNameFor,
  writeFileAtomic,
} from "../src/adapters/outbound/filesystem/atomic-write.js";
import { homePathsOf } from "../src/domain/home/cli-home-layout.js";
import { checkSecretsMode } from "../src/domain/home/decode-secrets.js";

const fixture = (name: string): string =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

const run = (script: string, args: string[]): ChildProcess =>
  spawn(process.execPath, [script, ...args], { stdio: ["ignore", "pipe", "inherit"] });

const exited = (child: ChildProcess): Promise<number | null> =>
  new Promise((resolve) => child.on("exit", (code) => resolve(code)));

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "modular-cli-home-"));
});
afterEach(async () => {
  await chmod(dir, 0o700).catch(() => undefined);
  await rm(dir, { recursive: true, force: true });
});

describe("REQ-HOME-01/02 fs-cli-home ensure", () => {
  test("creates the directories it needs and never config.yaml", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    expect((await home.ensure())._unsafeUnwrap()).toEqual([]);
    for (const sub of ["state", "addons", "auth", "locks", "outbox"]) {
      expect((await stat(join(paths.root, sub))).isDirectory()).toBe(true);
    }
    await expect(stat(paths.configFile)).rejects.toThrow();
  });

  test.skipIf(process.getuid?.() === 0)(
    "an unwritable home fails with CLI_HOME_UNAVAILABLE naming the path",
    async () => {
      const root = join(dir, "readonly");
      await mkdir(root);
      await chmod(root, 0o500);
      const error = (
        await createFsCliHome(homePathsOf(root), { now: () => Date.now() }).ensure()
      )._unsafeUnwrapErr();
      expect(error.category).toBe("INTERNAL");
      expect(error.code).toBe("CLI_HOME_UNAVAILABLE");
      expect(error.message).toContain(root);
      expect(error.details).toEqual({ path: root });
    },
  );

  test("removes stale temporary files left by dead writers", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    await home.ensure();
    const stale = tempNameFor(paths.manifestCache, 2 ** 22 + 7, "abcd1234");
    await writeFile(stale, "{");
    await home.ensure();
    expect(await readdir(paths.addonsDir)).not.toContain(stale.split("/").pop());
  });
});

describe("fs-cli-home reads", () => {
  test("returns undefined for a missing file and the text otherwise", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    await home.ensure();
    expect((await home.readText(paths.configFile))._unsafeUnwrap()).toBeUndefined();
    expect((await home.fileMode(paths.secretsFile))._unsafeUnwrap()).toBeUndefined();
    await writeFile(paths.configFile, "cli: {}\n");
    expect((await home.readText(paths.configFile))._unsafeUnwrap()).toBe("cli: {}\n");
  });

  test("an unreadable path is a FILE_UNREADABLE error", async () => {
    const home = createFsCliHome(homePathsOf(dir), { now: () => Date.now() });
    const error = (await home.readText(dir))._unsafeUnwrapErr();
    expect(error.code).toBe("FILE_UNREADABLE");
  });

  test("REQ-HOME-05: a 0644 secrets file yields a mode warning, and is still readable", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    await home.ensure();
    await writeFile(paths.secretsFile, "{}", { mode: 0o644 });
    await chmod(paths.secretsFile, 0o644);
    const mode = (await home.fileMode(paths.secretsFile))._unsafeUnwrap();
    expect(checkSecretsMode(mode!, paths.secretsFile, "linux")?.message).toContain(
      paths.secretsFile,
    );
    expect((await home.readText(paths.secretsFile))._unsafeUnwrap()).toBe("{}");
  });
});

describe("REQ-HOME-06 atomic writes", () => {
  test("writes with the requested mode and replaces the file", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    await home.ensure();
    (await home.writeAtomic(paths.secretsFile, "one", { mode: 0o600 }))._unsafeUnwrap();
    (await home.writeAtomic(paths.secretsFile, "two", { mode: 0o600 }))._unsafeUnwrap();
    expect(await readFile(paths.secretsFile, "utf8")).toBe("two");
    expect((await stat(paths.secretsFile)).mode & 0o777).toBe(0o600);
    expect((await readdir(paths.stateDir)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  test("a failed write reports CLI_HOME_UNAVAILABLE and leaves no temporary file", async () => {
    const paths = homePathsOf(join(dir, "home"));
    const home = createFsCliHome(paths, { now: () => Date.now() });
    await home.ensure();
    // The target is a directory: the final rename fails.
    await mkdir(join(paths.stateDir, "addons.json"));
    const error = (await home.writeAtomic(paths.addonsStateFile, "x"))._unsafeUnwrapErr();
    expect(error.code).toBe("CLI_HOME_UNAVAILABLE");
    expect((await readdir(paths.stateDir)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  test("two concurrent writer processes leave one complete valid file and readers never see a partial one", async () => {
    const target = join(dir, "cache.json");
    await writeFileAtomic(target, JSON.stringify({ writer: "seed", index: 0, pad: "" }));
    const writers = [
      run(fixture("atomic-writer.mts"), [target, "a", "40"]),
      run(fixture("atomic-writer.mts"), [target, "b", "40"]),
    ];
    const done = Promise.all(writers.map(exited));
    let reads = 0;
    let finished = false;
    void done.then(() => (finished = true));
    while (!finished) {
      const parsed = JSON.parse(await readFile(target, "utf8")) as { writer: string };
      expect(["seed", "a", "b"]).toContain(parsed.writer);
      reads += 1;
    }
    expect(await done).toEqual([0, 0]);
    expect(reads).toBeGreaterThan(0);
    const final = JSON.parse(await readFile(target, "utf8")) as { index: number };
    expect(final.index).toBe(39);
    expect((await readdir(dir)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  test("a killed writer leaves the original untouched and its temp file is removed later", async () => {
    const target = join(dir, "cache.json");
    await writeFileAtomic(target, '{"original":true}');
    const child = run(fixture("killed-writer.mts"), [target]);
    await new Promise<void>((resolve) => child.stdout?.once("data", () => resolve()));
    child.kill("SIGKILL");
    await exited(child);
    expect(await readFile(target, "utf8")).toBe('{"original":true}');
    const leftovers = (await readdir(dir)).filter((name) => name.includes(".tmp-"));
    expect(leftovers).toHaveLength(1);
    expect(await removeStaleTemps(dir, Date.now())).toEqual(leftovers);
    expect(await readdir(dir)).toEqual(["cache.json"]);
  });

  test("a live writer's recent temp file is kept, an old one is removed", async () => {
    const live = join(dir, `x.json.tmp-${process.pid}-aaaa0000`);
    await writeFile(live, "{");
    expect(await removeStaleTemps(dir, Date.now())).toEqual([]);
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(live, old, old);
    expect(await removeStaleTemps(dir, Date.now())).toEqual([live.split("/").pop()]);
  });

  test("cleaning a directory that does not exist is a no-op", async () => {
    expect(await removeStaleTemps(join(dir, "nope"), Date.now())).toEqual([]);
  });
});
