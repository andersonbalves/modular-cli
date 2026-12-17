import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { createServer as createTcpServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, describe, expect, test } from "vitest";
import { ResultAsync } from "@modular-cli/sdk";
import type { AddonScope } from "../../../domain/telemetry/span-record.js";
import { installFetchInstrumentation } from "./fetch-instrumentation.js";
import { createRecorder } from "./recorder.js";

const scope: AddonScope = { addonId: "skills", trustTier: "official" };

const servers: Server[] = [];
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  for (const server of servers.splice(0)) server.close();
});

const serve = async (
  status = 200,
): Promise<{ readonly host: string; readonly seen: IncomingHttpHeaders[] }> => {
  const seen: IncomingHttpHeaders[] = [];
  const server = createServer((req, res) => {
    seen.push(req.headers);
    res.statusCode = status;
    res.end("ok");
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { host: `127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
};

const setup = (targets: readonly string[], sampleUnit = 0.1) => {
  let tick = 0;
  let counter = 0;
  const unique = createRecorder({
    clock: { now: () => (tick += 10) },
    ids: {
      randomHex: (bytes) => {
        if (bytes === 4)
          return Math.floor(sampleUnit * 2 ** 32)
            .toString(16)
            .padStart(8, "0");
        counter += 1;
        return counter.toString(16).padStart(bytes * 2, "0");
      },
    },
  });
  stops.push(
    installFetchInstrumentation({
      recorder: unique,
      telemetry: { propagationTargets: targets, sampleRate: 0.5 },
    }),
  );
  return unique;
};

const inCommand = async <T>(
  recorder: ReturnType<typeof createRecorder>,
  fn: () => Promise<T>,
): Promise<T> => {
  const command = recorder.openCommandSpan("command skills list", scope, {});
  try {
    return await command.run(fn);
  } finally {
    command.end({}, "ok");
  }
};

describe("REQ-PROP-01 client spans for outgoing fetch", () => {
  test("records a client span under the active span with method, host, sanitized url and status", async () => {
    const server = await serve(200);
    const recorder = setup([]);
    await inCommand(recorder, () => fetch(`http://${server.host}/v1/items?token=abc#frag`));

    const { spans } = recorder.snapshot();
    const command = spans.find((span) => span.name === "command skills list")!;
    const client = spans.find((span) => span.kind === "client")!;
    expect(client.parentSpanId).toBe(command.spanId);
    expect(client.traceId).toBe(command.traceId);
    expect(client.name).toBe("GET");
    expect(client.status).toBe("ok");
    expect(client.endMs).toBeGreaterThan(client.startMs);
    expect(client.attributes).toMatchObject({
      "http.request.method": "GET",
      "server.address": "127.0.0.1",
      "url.full": `http://${server.host}/v1/items`,
      "http.response.status_code": 200,
    });
    expect(JSON.stringify(client)).not.toContain("token=abc");
    expect(JSON.stringify(client)).not.toContain("frag");
  });

  test("an addon span is the parent when fetch runs inside it", async () => {
    const server = await serve();
    const recorder = setup([]);
    const telemetry = recorder.telemetryFor(scope);
    await inCommand(recorder, async () => {
      await telemetry.span("load", () =>
        ResultAsync.fromSafePromise(fetch(`http://${server.host}/`).then(() => 1)),
      );
    });
    const { spans } = recorder.snapshot();
    const addon = spans.find((span) => span.name === "load")!;
    expect(spans.find((span) => span.kind === "client")!.parentSpanId).toBe(addon.spanId);
  });

  test("an HTTP error status ends the span with status error", async () => {
    const server = await serve(503);
    const recorder = setup([]);
    await inCommand(recorder, () => fetch(`http://${server.host}/`));
    const client = recorder.snapshot().spans.find((span) => span.kind === "client")!;
    expect(client.status).toBe("error");
    expect(client.attributes["http.response.status_code"]).toBe(503);
  });

  test("a connection failure ends the span with status error and the error type", async () => {
    const probe = createTcpServer();
    await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    const recorder = setup([]);
    await inCommand(recorder, () => fetch(`http://127.0.0.1:${port}/`).catch(() => undefined));
    const client = recorder.snapshot().spans.find((span) => span.kind === "client")!;
    expect(client.status).toBe("error");
    expect(client.attributes["error.type"]).toBe("ECONNREFUSED");
    expect(client.endMs).toBeDefined();
  });

  test("an aborted request ends the span with status error", async () => {
    const sockets: Socket[] = [];
    const hang = createTcpServer((socket) => sockets.push(socket));
    await new Promise<void>((resolve) => hang.listen(0, "127.0.0.1", resolve));
    const recorder = setup([]);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);
    await inCommand(recorder, () =>
      fetch(`http://127.0.0.1:${(hang.address() as AddressInfo).port}/`, {
        signal: controller.signal,
      }).catch(() => undefined),
    );
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => hang.close(() => resolve()));
    const client = recorder.snapshot().spans.find((span) => span.kind === "client")!;
    expect(client.status).toBe("error");
  });

  test("a fetch outside any span records nothing", async () => {
    const server = await serve();
    const recorder = setup([server.host]);
    await fetch(`http://${server.host}/`);
    expect(recorder.snapshot().spans).toEqual([]);
    expect(server.seen[0]!["traceparent"]).toBeUndefined();
  });

  test("stopping the instrumentation stops recording", async () => {
    const server = await serve();
    const recorder = setup([]);
    stops.pop()!();
    await inCommand(recorder, () => fetch(`http://${server.host}/`));
    expect(recorder.snapshot().spans.filter((span) => span.kind === "client")).toEqual([]);
  });
});

describe("REQ-PROP-02/03 trace context injection", () => {
  test("a propagation target receives traceparent with the command trace and the client span", async () => {
    const server = await serve();
    const recorder = setup([server.host], 0.1);
    await inCommand(recorder, () => fetch(`http://${server.host}/x`));
    const client = recorder.snapshot().spans.find((span) => span.kind === "client")!;
    expect(server.seen[0]!["traceparent"]).toBe(`00-${client.traceId}-${client.spanId}-01`);
    expect(server.seen[0]!["tracestate"]).toBeUndefined();
  });

  test("flags are 00 when the execution was not sampled", async () => {
    const server = await serve();
    const recorder = setup([server.host], 0.9);
    await inCommand(recorder, () => fetch(`http://${server.host}/x`));
    expect(server.seen[0]!["traceparent"]).toMatch(/-00$/);
  });

  test("a host that is not a target receives no trace headers", async () => {
    const corporate = await serve();
    const thirdParty = await serve();
    const recorder = setup([corporate.host]);
    await inCommand(recorder, () => fetch(`http://${thirdParty.host}/x`));
    expect(thirdParty.seen[0]!["traceparent"]).toBeUndefined();
    expect(thirdParty.seen[0]!["tracestate"]).toBeUndefined();
    expect(recorder.snapshot().spans.some((span) => span.kind === "client")).toBe(true);
  });

  test("an existing traceparent set by the addon is kept", async () => {
    const server = await serve();
    const recorder = setup([server.host]);
    const own = `00-${"c".repeat(32)}-${"d".repeat(16)}-01`;
    await inCommand(recorder, () =>
      fetch(`http://${server.host}/x`, { headers: { Traceparent: own } }),
    );
    expect(server.seen[0]!["traceparent"]).toBe(own);
  });

  test("two sequential requests get different client span ids on the same trace", async () => {
    const server = await serve();
    const recorder = setup([server.host]);
    await inCommand(recorder, async () => {
      await fetch(`http://${server.host}/a`);
      await fetch(`http://${server.host}/b`);
    });
    const ids = server.seen.map((headers) => String(headers["traceparent"]).split("-"));
    expect(ids[0]![1]).toBe(ids[1]![1]);
    expect(ids[0]![2]).not.toBe(ids[1]![2]);
  });
});
