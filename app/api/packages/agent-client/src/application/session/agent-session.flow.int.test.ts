import { RequestError } from "@agentclientprotocol/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import { fakeAgent, INITIALIZED } from "../../../test/fake-agent.js";
import {
  startAgent,
  type AgentCallbacks,
  type AgentConnection,
  type AgentStart,
} from "./agent-session.flow.js";

const START: AgentStart = {
  agentName: "Devin",
  executable: "devin",
  args: ["acp"],
  cwd: "/work",
  client: { name: "modular-cli", version: "0" },
};

const callbacks = (overrides: Partial<AgentCallbacks> = {}) => {
  const log = {
    opened: [] as unknown[],
    updates: [] as unknown[],
    exits: [] as unknown[],
    debug: [] as string[],
  };
  const value: AgentCallbacks = {
    onOpened: (session) => log.opened.push(session),
    onUpdate: (sessionId, update) => log.updates.push({ sessionId, update }),
    onPermission: () => Promise.resolve({ outcome: { outcome: "cancelled" } }),
    onExit: (exit, stderr) => log.exits.push({ exit, stderr }),
    debug: (message) => log.debug.push(message),
    ...overrides,
  };
  return { log, value };
};

const message = (text: string) => ({
  sessionUpdate: "agent_message_chunk" as const,
  content: { type: "text" as const, text },
});

const connect = async (
  agent: ReturnType<typeof fakeAgent>,
  cb = callbacks(),
  start: Partial<AgentStart> = {},
) => {
  const context = createTestContext({ process: agent.handler });
  const result = await startAgent(context, { ...START, ...start }, cb.value);
  return { context, cb, result };
};

const open = async (agent: ReturnType<typeof fakeAgent>, cb = callbacks()) => {
  const { result, context } = await connect(agent, cb);
  return { connection: result._unsafeUnwrap() as AgentConnection, context, cb };
};

describe("REQ-AGENT-01 start and handshake", () => {
  test("a compatible agent opens a session; early updates are delivered after it opens", async () => {
    const agent = fakeAgent((connection) => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: async () => {
        await connection.sessionUpdate({ sessionId: "s1", update: message("oi") });
        return { sessionId: "s1" };
      },
    }));
    const { connection, cb } = await open(agent);
    const opened = (await connection.openSession({ kind: "new" }))._unsafeUnwrap();
    expect(opened).toMatchObject({ kind: "opened", sessionId: "s1" });
    expect(cb.log.opened).toEqual([{ sessionId: "s1" }]);
    await vi.waitFor(() =>
      expect(cb.log.updates).toEqual([{ sessionId: "s1", update: message("oi") }]),
    );
    expect(connection.info.loadSession).toBe(true);
  });

  test("an incompatible version is AGENT_INCOMPATIBLE and the process is killed", async () => {
    const agent = fakeAgent(() => ({
      initialize: () => Promise.resolve({ ...INITIALIZED, protocolVersion: 2 }),
    }));
    const { result, context } = await connect(agent);
    const error = result._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/AGENT_INCOMPATIBLE");
    expect(error.message).toContain("2");
    expect(context.captures.processes[0]?.killed).toBe(true);
  });

  test("death before initialize is AGENT_START_FAILED with the exit status and stderr", async () => {
    const { result } = await connect({
      handler: () => ({ stderr: ["boom \u001b[2J"], exit: { code: 1 } }),
      controls: {
        connection: () => {
          throw new Error("none");
        },
        crash: () => undefined,
        spawns: () => 1,
      },
    });
    const error = result._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("INTERNAL/AGENT_START_FAILED");
    expect(error.cause).toMatchObject({ status: "código 1", stderr: ["boom "] });
  });

  test("no answer within the start timeout is AGENT_TIMEOUT and the process is killed", async () => {
    const agent = fakeAgent(() => ({ initialize: () => new Promise(() => undefined) }));
    const { result, context } = await connect(agent, callbacks(), { startTimeoutMs: 40 });
    const error = result._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("NETWORK/AGENT_TIMEOUT");
    expect(context.captures.processes[0]?.killed).toBe(true);
  });

  test("a missing executable surfaces EXECUTABLE_NOT_FOUND from the port", async () => {
    const context = createTestContext();
    const result = await startAgent(context, START, callbacks().value);
    expect(result._unsafeUnwrapErr().code).toBe("EXECUTABLE_NOT_FOUND");
  });

  test("the client declares no file system and no terminal", async () => {
    let params: unknown;
    const agent = fakeAgent(() => ({
      initialize: (request) => {
        params = request;
        return Promise.resolve(INITIALIZED);
      },
    }));
    await open(agent);
    expect(params).toMatchObject({
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: "modular-cli", version: "0" },
    });
  });
});

describe("REQ-AGENT-02 authentication", () => {
  const authAgent = (authenticate: () => Promise<unknown>) => {
    let authed = false;
    return fakeAgent(() => ({
      initialize: () =>
        Promise.resolve({
          ...INITIALIZED,
          authMethods: [{ id: "devin-browser", name: "Log in with browser" }],
        }),
      authenticate: async () => {
        await authenticate();
        authed = true;
        return {};
      },
      newSession: () => {
        if (!authed) throw RequestError.authRequired();
        return Promise.resolve({ sessionId: "s1" });
      },
    }));
  };

  test("auth required lists the methods; after authenticate the session opens", async () => {
    const { connection } = await open(authAgent(() => Promise.resolve()));
    const first = (await connection.openSession({ kind: "new" }))._unsafeUnwrap();
    expect(first).toEqual({
      kind: "needsAuth",
      methods: [{ id: "devin-browser", name: "Log in with browser", description: undefined }],
    });
    expect((await connection.authenticate("devin-browser")).isOk()).toBe(true);
    expect((await connection.openSession({ kind: "new" }))._unsafeUnwrap()).toMatchObject({
      kind: "opened",
    });
  });

  test("a failed authenticate is AGENT_AUTH_FAILED and the user may pick again", async () => {
    const { connection } = await open(authAgent(() => Promise.reject(new Error("no"))));
    await connection.openSession({ kind: "new" });
    const error = (await connection.authenticate("devin-browser"))._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("AUTH/AGENT_AUTH_FAILED");
  });
});

describe("REQ-AGENT-03 sessions", () => {
  const sessions = (extra: Record<string, unknown> = {}) =>
    fakeAgent((connection) => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: () => Promise.resolve({ sessionId: "fresh" }),
      listSessions: () =>
        Promise.resolve({
          sessions: [
            { sessionId: "old", cwd: "/work", updatedAt: "2026-01-01T00:00:00Z" },
            { sessionId: "latest", cwd: "/work", updatedAt: "2026-02-01T00:00:00Z" },
          ],
        }),
      loadSession: async (request) => {
        if (request.sessionId === "s9") throw RequestError.resourceNotFound();
        await connection.sessionUpdate({
          sessionId: request.sessionId,
          update: { sessionUpdate: "user_message_chunk", content: { type: "text", text: "antes" } },
        });
        return {};
      },
      ...extra,
    }));

  test("resume by id replays the history after the transcript was opened", async () => {
    const { connection, cb } = await open(sessions());
    const result = (
      await connection.openSession({ kind: "load", sessionId: "s1" })
    )._unsafeUnwrap();
    expect(result).toMatchObject({ kind: "opened", sessionId: "s1" });
    expect(cb.log.opened).toEqual([{ sessionId: "s1" }]);
    await vi.waitFor(() => expect(cb.log.updates).toHaveLength(1));
  });

  test("continue loads the most recently updated session", async () => {
    const { connection } = await open(sessions());
    const result = (await connection.openSession({ kind: "continue" }))._unsafeUnwrap();
    expect(result).toMatchObject({ kind: "opened", sessionId: "latest" });
  });

  test("continue with no sessions opens a new one", async () => {
    const { connection } = await open(
      sessions({ listSessions: () => Promise.resolve({ sessions: [] }) }),
    );
    expect((await connection.openSession({ kind: "continue" }))._unsafeUnwrap()).toMatchObject({
      sessionId: "fresh",
    });
  });

  test("an agent without loadSession is AGENT_UNSUPPORTED", async () => {
    const agent = fakeAgent(() => ({
      initialize: () =>
        Promise.resolve({ protocolVersion: 1, agentCapabilities: { loadSession: false } }),
    }));
    const { connection } = await open(agent);
    const error = (
      await connection.openSession({ kind: "load", sessionId: "s1" })
    )._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/AGENT_UNSUPPORTED");
  });

  test("an unknown session is AGENT_SESSION_NOT_FOUND naming it", async () => {
    const { connection } = await open(sessions());
    const error = (
      await connection.openSession({ kind: "load", sessionId: "s9" })
    )._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("NOT_FOUND/AGENT_SESSION_NOT_FOUND");
    expect(error.message).toContain("s9");
  });
});

describe("REQ-AGENT-12 untrusted output", () => {
  test("a malformed update reaches the consumer as data and leaves a content-free debug note", async () => {
    const agent = fakeAgent((connection) => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: async () => {
        await connection.sessionUpdate({ sessionId: "s1", update: "nope" as never });
        return { sessionId: "s1" };
      },
    }));
    const { connection, cb } = await open(agent);
    await connection.openSession({ kind: "new" });
    await vi.waitFor(() => expect(cb.log.debug).toEqual(["session/update malformado"]));
    expect(JSON.stringify(cb.log.debug)).not.toContain("nope");
  });
});

describe("REQ-AGENT-11 crash and restart", () => {
  test("a crash reports the exit and stderr; restarting loads the same session", async () => {
    const agent = fakeAgent(() => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: () => Promise.resolve({ sessionId: "s1" }),
      loadSession: () => Promise.resolve({}),
    }));
    const { connection, cb, context } = await open(agent);
    await connection.openSession({ kind: "new" });
    agent.controls.crash(1);
    await vi.waitFor(() => expect(cb.log.exits).toHaveLength(1));
    expect(cb.log.exits[0]).toMatchObject({ exit: { code: 1, signal: null } });

    const restarted = (await startAgent(context, START, cb.value))._unsafeUnwrap();
    const again = (await restarted.openSession({ kind: "load", sessionId: "s1" }))._unsafeUnwrap();
    expect(again).toMatchObject({ kind: "opened", sessionId: "s1" });
    expect(agent.controls.spawns()).toBe(2);
  });

  test("closing on purpose does not report an exit, and kills the process", async () => {
    const agent = fakeAgent(() => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: () => Promise.resolve({ sessionId: "s1" }),
      closeSession: () => Promise.resolve({}),
    }));
    const { connection, cb, context } = await open(agent);
    await connection.openSession({ kind: "new" });
    await connection.close("s1");
    expect(cb.log.exits).toEqual([]);
    expect(context.captures.processes[0]?.killed).toBe(true);
  });
});
