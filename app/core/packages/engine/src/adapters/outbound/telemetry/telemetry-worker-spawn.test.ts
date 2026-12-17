import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { metaRecord, recordsOf, toJsonl } from "../../../domain/telemetry/outbox-record.js";
import { createWorkerSpawner } from "./telemetry-worker-spawn.js";
import { runTelemetryWorker, WORKER_LOCK } from "./telemetry-worker.js";

const WORKER_ENTRY = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "dist",
  "adapters",
  "outbound",
  "telemetry",
  "telemetry-worker-entry.js",
);

const roots: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const tempHome = async (): Promise<{ root: string; outboxDir: string; locksDir: string }> => {
  const root = await mkdtemp(join(tmpdir(), "spawn-"));
  roots.push(root);
  await mkdir(join(root, "outbox"), { recursive: true });
  return { root, outboxDir: join(root, "outbox"), locksDir: join(root, "locks") };
};

const fakeSpawn = () => {
  const calls: { command: string; args: readonly string[]; options: Record<string, unknown> }[] =
    [];
  let unrefs = 0;
  const impl = ((command: string, args: readonly string[], options: Record<string, unknown>) => {
    calls.push({ command, args, options });
    return { on: () => undefined, unref: () => (unrefs += 1) };
  }) as unknown as typeof spawn;
  return { impl, calls, unrefs: () => unrefs };
};

describe("REQ-TEL-06 worker spawner", () => {
  test("spawns a detached, stdio-less, unref'd worker with the home and the endpoint", async () => {
    const home = await tempHome();
    const fake = fakeSpawn();
    const spawner = createWorkerSpawner({
      homeRoot: home.root,
      locksDir: home.locksDir,
      entry: () => "/engine/dist/adapters/outbound/telemetry/telemetry-worker-entry.js",
      nodePath: "/usr/bin/node",
      spawn: fake.impl,
    });
    expect((await spawner.ensureRunning("http://collector:4318"))._unsafeUnwrap()).toBe("started");
    expect(fake.calls).toEqual([
      {
        command: "/usr/bin/node",
        args: [
          "/engine/dist/adapters/outbound/telemetry/telemetry-worker-entry.js",
          home.root,
          "http://collector:4318",
        ],
        options: { detached: true, stdio: "ignore", windowsHide: true, cwd: home.root },
      },
    ]);
    expect(fake.unrefs()).toBe(1);
  });

  test("does not spawn while another worker holds the lock", async () => {
    const home = await tempHome();
    const slow = createServer((_req, res) => setTimeout(() => res.end("{}"), 500));
    servers.push(slow);
    await new Promise<void>((resolve) => slow.listen(0, "127.0.0.1", resolve));
    await writeFile(
      join(home.outboxDir, "0000000000001-1.jsonl"),
      toJsonl([
        metaRecord({ serviceVersion: "1", os: "linux", arch: "x64" }, 0, 1),
        ...recordsOf(
          {
            spans: [],
            logs: [],
            audits: [{ name: "security.env_denied", attributes: {}, atMs: 1 }],
            events: [],
          },
          "a".repeat(32),
        ),
      ]),
    );
    const running = runTelemetryWorker({
      outboxDir: home.outboxDir,
      locksDir: home.locksDir,
      endpoint: `http://127.0.0.1:${(slow.address() as AddressInfo).port}`,
      fetch,
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      lockMetadata: { pid: process.pid, hostname: "h", startedAt: "t", command: "w" },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const fake = fakeSpawn();
    const spawner = createWorkerSpawner({
      homeRoot: home.root,
      locksDir: home.locksDir,
      entry: () => "x",
      nodePath: "node",
      spawn: fake.impl,
    });
    expect((await spawner.ensureRunning("http://x"))._unsafeUnwrap()).toBe("running");
    expect(fake.calls).toEqual([]);
    await running;
    expect((await spawner.ensureRunning("http://x"))._unsafeUnwrap()).toBe("started");
    expect(WORKER_LOCK).toBe("telemetry-worker.lock");
  });

  test("a spawn that throws is an error value, never an exception", async () => {
    const home = await tempHome();
    const spawner = createWorkerSpawner({
      homeRoot: home.root,
      locksDir: home.locksDir,
      entry: () => "x",
      nodePath: "node",
      spawn: (() => {
        throw new Error("EACCES");
      }) as unknown as typeof spawn,
    });
    const result = await spawner.ensureRunning("http://x");
    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr().code).toBe("TELEMETRY_WORKER_UNAVAILABLE");
  });

  test("an unresolvable entry is an error value", async () => {
    const home = await tempHome();
    const spawner = createWorkerSpawner({
      homeRoot: home.root,
      locksDir: home.locksDir,
      entry: () => {
        throw new Error("cannot resolve");
      },
      nodePath: "node",
      spawn: fakeSpawn().impl,
    });
    expect((await spawner.ensureRunning("http://x")).isErr()).toBe(true);
  });

  test("the real worker process exports the outbox without the caller waiting for a slow collector", async () => {
    const home = await tempHome();
    const received: string[] = [];
    const slow = createServer((req, res) => {
      received.push(req.url ?? "");
      setTimeout(() => res.end("{}"), 800);
    });
    servers.push(slow);
    await new Promise<void>((resolve) => slow.listen(0, "127.0.0.1", resolve));
    const file = join(home.outboxDir, "0000000000001-1.jsonl");
    await writeFile(
      file,
      toJsonl([
        metaRecord({ serviceVersion: "1", os: "linux", arch: "x64" }, 0, 1),
        ...recordsOf(
          {
            spans: [],
            logs: [],
            audits: [{ name: "security.env_denied", attributes: {}, atMs: 1 }],
            events: [],
          },
          "a".repeat(32),
        ),
      ]),
    );
    const spawner = createWorkerSpawner({
      homeRoot: home.root,
      locksDir: home.locksDir,
      entry: () => WORKER_ENTRY,
      nodePath: process.execPath,
    });

    const startedAt = Date.now();
    const result = await spawner.ensureRunning(
      `http://127.0.0.1:${(slow.address() as AddressInfo).port}`,
    );
    const elapsed = Date.now() - startedAt;

    expect(result._unsafeUnwrap()).toBe("started");
    expect(elapsed).toBeLessThan(700);
    expect(await readdir(home.outboxDir)).toEqual(["0000000000001-1.jsonl"]);
    for (
      let attempt = 0;
      attempt < 60 && (await readdir(home.outboxDir)).length > 0;
      attempt += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(await readdir(home.outboxDir)).toEqual([]);
    expect(received).toEqual(["/v1/logs"]);
  });
});
