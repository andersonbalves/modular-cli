import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { createServer, type Server } from "node:http";
import { createServer as createTcpServer } from "node:net";
import type { AddressInfo, Socket } from "node:net";
import { afterEach, describe, expect, test } from "vitest";

/**
 * Spike D4 (observability): the `undici:request:*` channels that Node publishes for global `fetch`.
 * These tests pin the contract the host relies on; they run on every runtime bump (ADR 0005).
 */

interface UndiciRequest {
  readonly origin: string;
  readonly method: string;
  readonly path: string;
  addHeader(name: string, value: string): void;
}

interface Subscription {
  readonly name: string;
  readonly handler: (message: unknown) => void;
}

const subscriptions: Subscription[] = [];
const servers: Server[] = [];

const on = (name: string, handler: (message: unknown) => void): void => {
  subscribe(name, handler);
  subscriptions.push({ name, handler });
};

afterEach(() => {
  for (const { name, handler } of subscriptions.splice(0)) unsubscribe(name, handler);
  for (const server of servers.splice(0)) server.close();
});

const listen = async (handler: Parameters<typeof createServer>[1]): Promise<number> => {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
};

describe("undici diagnostics channels for global fetch (spike D4)", () => {
  test("create exposes origin, method and path, and a header added there reaches the server", async () => {
    let received: string | undefined;
    const port = await listen((req, res) => {
      received = req.headers["traceparent"] as string | undefined;
      res.end("ok");
    });
    const created: UndiciRequest[] = [];
    on("undici:request:create", (message) => {
      const { request } = message as { request: UndiciRequest };
      created.push(request);
      request.addHeader("traceparent", `00-${"a".repeat(32)}-${"b".repeat(16)}-01`);
    });

    await fetch(`http://127.0.0.1:${port}/path?secret=1`);

    expect(created).toHaveLength(1);
    expect(created[0]?.origin).toBe(`http://127.0.0.1:${port}`);
    expect(created[0]?.method).toBe("GET");
    expect(created[0]?.path).toBe("/path?secret=1");
    expect(received).toBe(`00-${"a".repeat(32)}-${"b".repeat(16)}-01`);
  });

  test("headers exposes the status and correlates to create by the request object", async () => {
    const port = await listen((_req, res) => {
      res.statusCode = 418;
      res.end();
    });
    let created: unknown;
    let answered: { request: unknown; response: { statusCode: number } } | undefined;
    on("undici:request:create", (message) => {
      created = (message as { request: unknown }).request;
    });
    on("undici:request:headers", (message) => {
      answered = message as typeof answered;
    });

    await fetch(`http://127.0.0.1:${port}/`);

    expect(answered?.response.statusCode).toBe(418);
    expect(answered?.request).toBe(created);
  });

  test("error is published when the connection fails, with the request and the cause code", async () => {
    const probe = createTcpServer();
    await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    let created: unknown;
    let failed: { request: unknown; error: Error & { code?: string } } | undefined;
    on("undici:request:create", (message) => {
      created = (message as { request: unknown }).request;
    });
    on("undici:request:error", (message) => {
      failed = message as typeof failed;
    });

    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();

    expect(failed?.request).toBe(created);
    expect(failed?.error.code).toBe("ECONNREFUSED");
  });

  test("error is published when the caller aborts", async () => {
    const sockets: Socket[] = [];
    const hang = createTcpServer((socket) => sockets.push(socket));
    await new Promise<void>((resolve) => hang.listen(0, "127.0.0.1", resolve));
    const port = (hang.address() as AddressInfo).port;
    let failed = false;
    on("undici:request:error", () => {
      failed = true;
    });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);

    await expect(
      fetch(`http://127.0.0.1:${port}/`, { signal: controller.signal }),
    ).rejects.toThrow();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => hang.close(() => resolve()));

    expect(failed).toBe(true);
  });
});
