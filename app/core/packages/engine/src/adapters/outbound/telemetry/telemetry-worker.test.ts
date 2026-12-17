import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { metaRecord, recordsOf, toJsonl } from "../../../domain/telemetry/outbox-record.js";
import type { RecordedData } from "../../../domain/telemetry/span-record.js";
import { runTelemetryWorker, type TelemetryWorkerOptions } from "./telemetry-worker.js";

const traceId = "a".repeat(32);
const scope = { addonId: "skills", trustTier: "official" as const };

const data = (withSpan = true): RecordedData => ({
  spans: withSpan
    ? [
        {
          traceId,
          spanId: "b".repeat(16),
          name: "command skills list",
          startMs: 1_700_000_000_000,
          endMs: 1_700_000_000_100,
          attributes: {},
          events: [],
          status: "ok",
        },
      ]
    : [],
  logs: [{ level: "info", message: "ola", metadata: {}, atMs: 1_700_000_000_050, scope, traceId }],
  audits: [],
  events: [],
});

const fileText = (withSpan = true): string =>
  toJsonl([
    metaRecord({ serviceVersion: "1.0.0", os: "linux", arch: "x64" }, 0, 1_700_000_000_000),
    ...recordsOf(data(withSpan), traceId),
  ]);

interface Collector {
  readonly url: string;
  readonly requests: { path: string; body: string }[];
}

const roots: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** A collector answering with the given statuses in order, then 200. */
const collector = async (
  statuses: readonly number[] = [],
  options: { readonly delayMs?: number } = {},
): Promise<Collector> => {
  const requests: Collector["requests"] = [];
  let index = 0;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      requests.push({ path: req.url ?? "", body });
      const status = statuses[index] ?? 200;
      index += 1;
      setTimeout(() => {
        res.statusCode = status;
        res.end("{}");
      }, options.delayMs ?? 0);
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
};

const homeWith = async (files: Record<string, string>) => {
  const root = await mkdtemp(join(tmpdir(), "worker-"));
  roots.push(root);
  const outboxDir = join(root, "outbox");
  await mkdir(outboxDir, { recursive: true });
  for (const [name, text] of Object.entries(files)) await writeFile(join(outboxDir, name), text);
  return { root, outboxDir, locksDir: join(root, "locks") };
};

const options = (
  home: { outboxDir: string; locksDir: string },
  endpoint: string,
  patch: Partial<TelemetryWorkerOptions> = {},
): TelemetryWorkerOptions => {
  let clock = 0;
  return {
    outboxDir: home.outboxDir,
    locksDir: home.locksDir,
    endpoint,
    fetch,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    lockMetadata: { pid: process.pid, hostname: "h", startedAt: "t", command: "telemetry-worker" },
    ...patch,
  };
};

describe("REQ-TEL-06 telemetry worker", () => {
  test("exports each file as OTLP traces and logs, deleting it only after 2xx, oldest first", async () => {
    const home = await homeWith({
      "0000000000002-1.jsonl": fileText(),
      "0000000000001-1.jsonl": fileText(),
    });
    const target = await collector();
    const result = await runTelemetryWorker(options(home, target.url));
    expect(result).toEqual({ kind: "drained", sent: 2 });
    expect(await readdir(home.outboxDir)).toEqual([]);
    expect(target.requests.map((request) => request.path)).toEqual([
      "/v1/traces",
      "/v1/logs",
      "/v1/traces",
      "/v1/logs",
    ]);
    const traces = JSON.parse(target.requests[0]!.body);
    expect(traces.resourceSpans[0].scopeSpans[0].spans[0].traceId).toBe(traceId);
  });

  test("a file without spans sends only logs", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText(false) });
    const target = await collector();
    await runTelemetryWorker(options(home, target.url));
    expect(target.requests.map((request) => request.path)).toEqual(["/v1/logs"]);
  });

  test("an empty outbox is drained at once without a request", async () => {
    const home = await homeWith({});
    const target = await collector();
    expect(await runTelemetryWorker(options(home, target.url))).toEqual({
      kind: "drained",
      sent: 0,
    });
    expect(target.requests).toEqual([]);
  });

  test("retries 503 then 200, with exponential backoff, and does not resend what already arrived", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const target = await collector([200, 503, 503, 200, 200]);
    const sleeps: number[] = [];
    const base = options(home, target.url);
    const result = await runTelemetryWorker({
      ...base,
      sleep: async (ms) => {
        sleeps.push(ms);
        await base.sleep(ms);
      },
    });
    expect(result).toEqual({ kind: "drained", sent: 1 });
    expect(sleeps).toEqual([1_000, 2_000]);
    // traces once (200), logs 503, 503, then 200: traces never repeated.
    expect(target.requests.map((request) => request.path)).toEqual([
      "/v1/traces",
      "/v1/logs",
      "/v1/logs",
      "/v1/logs",
    ]);
    expect(await readdir(home.outboxDir)).toEqual([]);
  });

  test("keeps the file while the collector fails and leaves it after the time budget", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const target = await collector(Array.from({ length: 50 }, () => 503));
    const result = await runTelemetryWorker(options(home, target.url, { budgetMs: 10_000 }));
    expect(result).toEqual({ kind: "budget", sent: 0, remaining: 1 });
    expect(await readdir(home.outboxDir)).toEqual(["0000000000001-1.jsonl"]);
  });

  test("backoff is capped at 60 seconds", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const target = await collector(Array.from({ length: 50 }, () => 503));
    const sleeps: number[] = [];
    const base = options(home, target.url, { budgetMs: 400_000 });
    await runTelemetryWorker({
      ...base,
      sleep: async (ms) => {
        sleeps.push(ms);
        await base.sleep(ms);
      },
    });
    expect(Math.max(...sleeps)).toBe(60_000);
    expect(sleeps.slice(0, 7)).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000]);
  });

  test("an unreachable collector leaves the files and ends within the budget", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const result = await runTelemetryWorker(
      options(home, "http://127.0.0.1:1", { budgetMs: 5_000 }),
    );
    expect(result.kind).toBe("budget");
    expect(await readdir(home.outboxDir)).toEqual(["0000000000001-1.jsonl"]);
  });

  test("a request that never answers is cut at the request timeout", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const target = await collector([], { delayMs: 3_000 });
    const result = await runTelemetryWorker(
      options(home, target.url, { requestTimeoutMs: 50, budgetMs: 2_500 }),
    );
    expect(result.kind).toBe("budget");
    expect(await readdir(home.outboxDir)).toHaveLength(1);
  });

  test("a file the collector rejects for good is left and does not block the next ones", async () => {
    const home = await homeWith({
      "0000000000001-1.jsonl": fileText(false),
      "0000000000002-1.jsonl": fileText(false),
    });
    const target = await collector([400, 200]);
    const result = await runTelemetryWorker(options(home, target.url));
    expect(result).toEqual({ kind: "drained", sent: 1 });
    expect(await readdir(home.outboxDir)).toEqual(["0000000000001-1.jsonl"]);
  });

  test("malformed lines are dropped and counted in the export", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": `not json\n${fileText(false)}` });
    const target = await collector();
    await runTelemetryWorker(options(home, target.url));
    expect(target.requests[0]!.body).toContain("telemetry.malformed_lines");
  });

  test("a file with only the meta record is deleted without a request", async () => {
    const home = await homeWith({
      "0000000000001-1.jsonl": toJsonl([
        metaRecord({ serviceVersion: "1", os: "linux", arch: "x64" }, 0, 1),
      ]),
    });
    const target = await collector();
    await runTelemetryWorker(options(home, target.url));
    expect(target.requests).toEqual([]);
    expect(await readdir(home.outboxDir)).toEqual([]);
  });

  test("a single worker runs: the second one finds the lock taken and exits", async () => {
    const home = await homeWith({ "0000000000001-1.jsonl": fileText() });
    const target = await collector([], { delayMs: 300 });
    const first = runTelemetryWorker(options(home, target.url));
    await new Promise((resolve) => setTimeout(resolve, 100));
    const second = await runTelemetryWorker(options(home, target.url));
    expect(second).toEqual({ kind: "busy" });
    expect((await first).kind).toBe("drained");
  });

  test("the lock is released when the worker ends", async () => {
    const home = await homeWith({});
    const target = await collector();
    await runTelemetryWorker(options(home, target.url));
    expect((await runTelemetryWorker(options(home, target.url))).kind).toBe("drained");
  });
});
