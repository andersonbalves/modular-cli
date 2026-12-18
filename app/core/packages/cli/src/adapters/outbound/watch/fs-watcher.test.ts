import { describe, expect, test } from "vitest";
import { createFakeTimers } from "../../../../test/fake-timers.js";
import { createFsWatcher, type FsLike } from "./fs-watcher.js";

type Listener = (event: string, filename: string | null) => void;

const makeFs = (files: Record<string, string>, directories: string[]) => {
  const watchers: {
    path: string;
    recursive: boolean;
    listener: Listener;
    errors: ((e: unknown) => void)[];
    closed: boolean;
  }[] = [];
  const fs: FsLike = {
    watch: (path, options, listener) => {
      const entry = {
        path,
        recursive: options.recursive,
        listener,
        errors: [] as ((e: unknown) => void)[],
        closed: false,
      };
      watchers.push(entry);
      return {
        close: () => void (entry.closed = true),
        on: (_event: string, handler: (e: unknown) => void) => {
          entry.errors.push(handler);
          return undefined as never;
        },
      } as never;
    },
    statSync: (path) => {
      if (directories.includes(path)) return { size: 0, mtimeMs: 0, isDirectory: () => true };
      const signature = files[path];
      if (signature === undefined) throw Object.assign(new Error("nope"), { code: "ENOENT" });
      return {
        size: signature.length,
        mtimeMs: Number(signature.length),
        isDirectory: () => false,
      } as never;
    },
    readdirSync: (path) =>
      [...Object.keys(files), ...directories]
        .filter((p) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes("/"))
        .map((p) => p.slice(path.length + 1)),
  };
  return { fs, watchers, files };
};

describe("REQ-WATCH-02 file events", () => {
  test("a changed file under a watched directory is reported once", () => {
    const { fs, watchers, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const changes: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    expect(watchers[0]).toMatchObject({ path: "/a/dist", recursive: true });
    files["/a/dist/i.js"] = "xyz";
    watchers[0]?.listener("change", "i.js");
    watchers[0]?.listener("change", "i.js");
    expect(changes).toEqual(["/a/dist/i.js"]);
  });

  test("an event that left size and mtime equal is ignored", () => {
    const { fs, watchers } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const changes: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    watchers[0]?.listener("change", "i.js");
    expect(changes).toEqual([]);
  });

  test("node_modules and .git are ignored", () => {
    const { fs, watchers, files } = makeFs({}, ["/a/dist"]);
    const changes: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    files["/a/dist/node_modules/x.js"] = "1";
    files["/a/dist/.git/HEAD"] = "1";
    watchers[0]?.listener("change", "node_modules/x.js");
    watchers[0]?.listener("change", ".git/HEAD");
    expect(changes).toEqual([]);
  });

  test("a removed file is a change", () => {
    const { fs, watchers, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const changes: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    delete files["/a/dist/i.js"];
    watchers[0]?.listener("rename", "i.js");
    expect(changes).toEqual(["/a/dist/i.js"]);
  });

  test("a file root is watched through its directory and only its own name counts", () => {
    const { fs, watchers, files } = makeFs({ "/a/package.json": "{}" }, []);
    const changes: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/package.json"],
      (p) => changes.push(p),
      () => {},
    );
    expect(watchers[0]).toMatchObject({ path: "/a", recursive: false });
    files["/a/other.txt"] = "1";
    files["/a/package.json"] = "{ }";
    watchers[0]?.listener("change", "other.txt");
    watchers[0]?.listener("change", "package.json");
    expect(changes).toEqual(["/a/package.json"]);
  });

  test("close stops the watchers and silences events", () => {
    const { fs, watchers, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const changes: string[] = [];
    const handle = createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    handle.close();
    files["/a/dist/i.js"] = "xyz";
    watchers[0]?.listener("change", "i.js");
    expect(watchers[0]?.closed).toBe(true);
    expect(changes).toEqual([]);
  });
});

describe("REQ-WATCH-09 polling", () => {
  test("a configured interval polls instead of watching and reports changes after the interval", () => {
    const { fs, watchers, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const timers = createFakeTimers();
    const changes: string[] = [];
    createFsWatcher({ fs, timers, pollIntervalMs: 500 }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    expect(watchers).toHaveLength(0);
    timers.advance(500);
    expect(changes).toEqual([]);
    files["/a/dist/i.js"] = "xyz";
    timers.advance(500);
    expect(changes).toEqual(["/a/dist/i.js"]);
    timers.advance(500);
    expect(changes).toHaveLength(1);
  });

  test("polling sees new and removed files", () => {
    const { fs, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const timers = createFakeTimers();
    const changes: string[] = [];
    createFsWatcher({ fs, timers, pollIntervalMs: 100 }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      () => {},
    );
    files["/a/dist/new.js"] = "n";
    delete files["/a/dist/i.js"];
    timers.advance(100);
    expect(changes.sort()).toEqual(["/a/dist/i.js", "/a/dist/new.js"]);
  });

  test("close stops the polling timer", () => {
    const { fs } = makeFs({}, ["/a/dist"]);
    const timers = createFakeTimers();
    createFsWatcher({ fs, timers, pollIntervalMs: 100 })
      .watch(
        ["/a/dist"],
        () => {},
        () => {},
      )
      .close();
    expect(timers.pending()).toBe(0);
  });
});

describe("watcher failure", () => {
  test("a watcher error falls back to polling with a warning naming the cause and interval", () => {
    const { fs, watchers, files } = makeFs({ "/a/dist/i.js": "x" }, ["/a/dist"]);
    const timers = createFakeTimers();
    const warnings: string[] = [];
    const changes: string[] = [];
    createFsWatcher({ fs, timers }).watch(
      ["/a/dist"],
      (p) => changes.push(p),
      (l) => warnings.push(l),
    );
    watchers[0]?.errors[0]?.(Object.assign(new Error("limit"), { code: "ENOSPC" }));
    expect(warnings[0]).toContain("ENOSPC");
    expect(warnings[0]).toContain("1000 ms");
    files["/a/dist/i.js"] = "xyz";
    timers.advance(1000);
    expect(changes).toEqual(["/a/dist/i.js"]);
  });

  test("a missing root falls back to polling", () => {
    const { fs } = makeFs({}, []);
    const warnings: string[] = [];
    createFsWatcher({ fs, timers: createFakeTimers() }).watch(
      ["/a/dist"],
      () => {},
      (l) => warnings.push(l),
    );
    expect(warnings[0]).toContain("ENOENT");
  });
});
