// REQ-DEV-13: the watch task, over fake commands and over real processes.
import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { describe, test } from "node:test";
import { type Job, planJobs, runJobs } from "./dev-watch.ts";

const plan = (linked: boolean) =>
  planJobs({ root: "/repo", home: "/repo/.user/.modular-cli", linked, cliArgs: ["showcase", "gallery"] });

describe("REQ-DEV-13 plan", () => {
  test("without links: core and examples watchers and the supervised CLI, and a note about app/api", () => {
    const { jobs, notes } = plan(false);
    assert.deepEqual(jobs.map((job) => job.name), ["app/core", "app/addons-examples", "cli"]);
    assert.match(notes.join("\n"), /app\/api is not watched/u);
    assert.match(notes.join("\n"), /task dev:link/u);
    assert.match(notes.join("\n"), /task dev:sync-api/u);
  });

  test("with links: app/api is watched too and no warning is printed", () => {
    const { jobs, notes } = plan(true);
    assert.deepEqual(jobs.map((job) => job.name), ["app/core", "app/addons-examples", "app/api", "cli"]);
    assert.doesNotMatch(notes.join("\n"), /not watched/u);
  });

  test("the CLI runs under --watch with the development home, and the watchers are detached", () => {
    const { jobs } = plan(true);
    const cli = jobs.at(-1) as Job;
    assert.equal(cli.primary, true);
    assert.deepEqual(cli.args.slice(1), ["--watch", "showcase", "gallery"]);
    assert.match(cli.args[0] ?? "", /dev\/bin-dev\.mjs$/u);
    assert.equal(cli.env?.["MODULAR_CLI_HOME"], "/repo/.user/.modular-cli");
    for (const job of jobs.slice(0, -1)) {
      assert.equal(job.detached, true);
      assert.deepEqual(job.args.slice(-2), ["run", "watch"]);
    }
  });
});

class FakeChild extends EventEmitter {
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  pid = 0;
  signals: string[] = [];
  readonly obeys: boolean;
  constructor(obeys: boolean) {
    super();
    this.obeys = obeys;
  }
  kill(signal: NodeJS.Signals): boolean {
    this.signals.push(signal);
    if (this.obeys || signal === "SIGKILL") {
      this.signalCode = signal;
      queueMicrotask(() => this.emit("exit", null, signal));
    }
    return true;
  }
  endBy(code: number): void {
    this.exitCode = code;
    this.emit("exit", code, null);
  }
}

const harness = (obeys = true) => {
  const children = new Map<string, FakeChild>();
  const controller = new AbortController();
  const jobs: Job[] = [
    { name: "watch-a", command: "a", args: [], cwd: "/", detached: false },
    { name: "watch-b", command: "b", args: [], cwd: "/", detached: false },
    { name: "cli", command: "c", args: [], cwd: "/", primary: true },
  ];
  const result = runJobs(jobs, {
    spawn: ((command: string) => {
      const child = new FakeChild(obeys);
      children.set({ a: "watch-a", b: "watch-b", c: "cli" }[command] ?? command, child);
      return child as unknown as ChildProcess;
    }) as never,
    signal: controller.signal,
    killAfterMs: 50,
    log: () => undefined,
  });
  return { children, controller, result };
};

describe("REQ-DEV-13 stop", () => {
  test("when the supervised CLI ends, every watcher is stopped and its code is the task's", async () => {
    const { children, result } = harness();
    children.get("cli")?.endBy(0);
    assert.equal(await result, 0);
    assert.deepEqual(children.get("watch-a")?.signals, ["SIGTERM"]);
    assert.deepEqual(children.get("watch-b")?.signals, ["SIGTERM"]);
  });

  test("a non-zero exit of the CLI is the task's exit code", async () => {
    const { children, result } = harness();
    children.get("cli")?.endBy(2);
    assert.equal(await result, 2);
  });

  test("a watcher that dies ends the task with 1 and stops the others", async () => {
    const { children, result } = harness();
    children.get("watch-a")?.endBy(1);
    assert.equal(await result, 1);
    assert.deepEqual(children.get("cli")?.signals, ["SIGTERM"]);
  });

  test("an abort (SIGTERM of the task) stops everything with 0", async () => {
    const { children, controller, result } = harness();
    controller.abort();
    assert.equal(await result, 0);
    for (const child of children.values()) assert.equal(child.signals[0], "SIGTERM");
  });

  test("a part that ignores SIGTERM is killed after the grace period", async () => {
    const { children, controller, result } = harness(false);
    controller.abort();
    assert.equal(await result, 0);
    for (const child of children.values()) assert.deepEqual(child.signals, ["SIGTERM", "SIGKILL"]);
  });
});

describe("REQ-DEV-13 stop with real processes", () => {
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  test("no process of a detached watcher tree is left after the task ends", async () => {
    // A "pnpm" that starts a grandchild, like pnpm starting tsc.
    const tree = `const { spawn } = require("node:child_process");
      const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
      console.log("GRANDCHILD " + child.pid);
      setInterval(() => {}, 1000);`;
    const controller = new AbortController();
    const grandchildren: number[] = [];
    const jobs: Job[] = [
      { name: "watch", command: process.execPath, args: ["-e", tree], cwd: "/", detached: true },
      { name: "cli", command: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], cwd: "/", primary: true },
    ];
    const result = runJobs(jobs, {
      spawn: ((command: string, args: string[], options: Parameters<typeof spawn>[2]) => {
        const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "inherit"] });
        child.stdout?.on("data", (chunk: Buffer) => {
          const match = /GRANDCHILD (\d+)/u.exec(chunk.toString());
          if (match) grandchildren.push(Number(match[1]));
        });
        return child;
      }) as never,
      signal: controller.signal,
      killAfterMs: 1000,
      log: () => undefined,
    });
    for (let waited = 0; grandchildren.length === 0 && waited < 5000; waited += 50) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(grandchildren.length, 1);
    assert.ok(alive(grandchildren[0] as number));
    controller.abort();
    assert.equal(await result, 0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(alive(grandchildren[0] as number), false);
  });
});
