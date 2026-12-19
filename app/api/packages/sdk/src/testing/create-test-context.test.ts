import { errAsync, okAsync } from "neverthrow";
import { describe, expect, test } from "vitest";
import { cliError } from "../domain/errors/cli-error.js";
import { FIXED_EPOCH } from "./fakes/clock.js";
import { httpTransportFailure } from "./fakes/auth-fake.js";
import { createTestContext } from "./create-test-context.js";

const codeOf = (error: { category: string; code: string }): string =>
  `${error.category}/${error.code}`;

describe("REQ-TKIT-02 defaults", () => {
  test("documented defaults", async () => {
    const context = createTestContext();
    expect(context.addonId).toBe("test-addon");
    expect(context.trustTier).toBe("official");
    expect(context.permissions).toEqual({ auth: true, env: [], spawn: ["*"] });
    expect(context.config.getCwd()).toBe("/workspace");
    expect(context.config.getCliSettings()).toEqual({ theme: "dark", telemetryEnabled: false });
    expect(context.config.getAddonSettings()).toEqual({});
    const session = (await context.auth.getSession())._unsafeUnwrap();
    expect(session).toEqual({ userId: "test-user", userName: "Test User", scopes: [] });
  });

  test("only the env passed in is visible, all granted", () => {
    const context = createTestContext({ env: { GITHUB_TOKEN: "t" } });
    expect(context.permissions.env).toEqual(["GITHUB_TOKEN"]);
    expect(context.config.getEnv("GITHUB_TOKEN")).toBe("t");
    expect(context.config.getEnv("HOME")).toBeUndefined();
  });

  test("options override addon id, tier, cwd, settings and addon section", () => {
    const context = createTestContext({
      addonId: "skills",
      trustTier: "community",
      cwd: "/x",
      cliSettings: { theme: "light" },
      addonSettings: { region: "br" },
    });
    expect(context.addonId).toBe("skills");
    expect(context.trustTier).toBe("community");
    expect(context.config.getCwd()).toBe("/x");
    expect(context.config.getCliSettings().theme).toBe("light");
    expect(context.config.getAddonSettings<{ region: string }>().region).toBe("br");
  });
});

describe("REQ-PORT-02 / REQ-TKIT-03 grants and sessions", () => {
  test("a variable that is set but not granted reads as undefined", () => {
    const context = createTestContext({
      env: { GITHUB_TOKEN: "t", HOME: "/home/x" },
      grantedPermissions: { env: ["GITHUB_TOKEN"] },
    });
    expect(context.config.getEnv("HOME")).toBeUndefined();
    expect(context.config.getEnv("GITHUB_TOKEN")).toBe("t");
  });

  test("auth not granted: every method is CAPABILITY_DENIED", async () => {
    const context = createTestContext({ grantedPermissions: { auth: false } });
    const results = [
      await context.auth.getSession(),
      await context.auth.requireSession(),
      await context.auth.withSession(() => okAsync(1)),
      await context.auth.fetch("https://api.example.com"),
    ];
    for (const result of results)
      expect(codeOf(result._unsafeUnwrapErr())).toBe("AUTH/CAPABILITY_DENIED");
    expect(context.captures.requests).toEqual([]);
  });

  test("no session", async () => {
    const context = createTestContext({ session: null });
    expect((await context.auth.getSession())._unsafeUnwrap()).toBeNull();
    for (const result of [
      await context.auth.requireSession(),
      await context.auth.withSession(() => okAsync(1)),
      await context.auth.fetch("https://api.example.com"),
    ]) {
      const error = result._unsafeUnwrapErr();
      expect(codeOf(error)).toBe("AUTH/NO_SESSION");
      expect(error.hint).toBe("Execute modular-cli login.");
    }
  });

  test("missing scope lists what is missing", async () => {
    const context = createTestContext({ scopes: ["skills:read"] });
    const error = (
      await context.auth.requireSession({ scopes: ["skills:read", "skills:write"] })
    )._unsafeUnwrapErr();
    expect(codeOf(error)).toBe("AUTH/INSUFFICIENT_SCOPES");
    expect(error.details).toEqual({ missing: "skills:write" });
    expect((await context.auth.requireSession({ scopes: ["skills:read"] })).isOk()).toBe(true);
  });

  test("withSession passes the session and keeps fn's outcome", async () => {
    const context = createTestContext({ scopes: ["a"] });
    expect((await context.auth.withSession((s) => okAsync(s.userId)))._unsafeUnwrap()).toBe(
      "test-user",
    );
    const failure = cliError.notFound("X", "m");
    expect((await context.auth.withSession(() => errAsync(failure)))._unsafeUnwrapErr()).toBe(
      failure,
    );
    expect(
      (await context.auth.withSession(() => okAsync(1), { scopes: ["b"] }))._unsafeUnwrapErr().code,
    ).toBe("INSUFFICIENT_SCOPES");
  });

  test("an explicit session is used, and the session exposes no credential", async () => {
    const context = createTestContext({ session: { userId: "u", userName: "U", scopes: ["s"] } });
    const session = (await context.auth.getSession())._unsafeUnwrap();
    expect(Object.keys(session ?? {}).toSorted()).toEqual(["scopes", "userId", "userName"]);
  });

  test("a returned session cannot change the fake's state", async () => {
    const context = createTestContext({ scopes: ["a"] });
    const first = (await context.auth.requireSession())._unsafeUnwrap();
    (first.scopes as string[]).push("hacked");
    expect((await context.auth.requireSession({ scopes: ["hacked"] })).isErr()).toBe(true);
  });
});

describe("REQ-TKIT-04 / REQ-PORT-09 simulated HTTP", () => {
  test("a stubbed response is returned and the request recorded", async () => {
    const context = createTestContext({
      http: () => Response.json({ ok: true }, { status: 200 }),
    });
    const response = (
      await context.auth.fetch("https://api.example.com/skills?x=1", {
        method: "post",
        headers: { "X-Test": "1" },
        body: "{}",
      })
    )._unsafeUnwrap();
    expect(await response.json()).toEqual({ ok: true });
    expect(context.captures.requests).toEqual([
      {
        url: "https://api.example.com/skills?x=1",
        method: "POST",
        headers: { "x-test": "1" },
        body: "{}",
      },
    ]);
  });

  test("a 404 is Ok", async () => {
    const context = createTestContext({ http: () => new Response("nope", { status: 404 }) });
    const response = (
      await context.auth.fetch(new URL("https://api.example.com/x"))
    )._unsafeUnwrap();
    expect(response.status).toBe(404);
    expect(context.captures.requests[0]?.method).toBe("GET");
  });

  test("an async handler is awaited", async () => {
    const context = createTestContext({ http: async () => new Response("late", { status: 201 }) });
    expect((await context.auth.fetch("https://a.test"))._unsafeUnwrap().status).toBe(201);
  });

  test("a transport failure is NETWORK/REQUEST_FAILED with the host", async () => {
    const cause = new Error("ECONNREFUSED");
    const context = createTestContext({ http: () => httpTransportFailure(cause) });
    const error = (await context.auth.fetch("https://api.example.com/x"))._unsafeUnwrapErr();
    expect(codeOf(error)).toBe("NETWORK/REQUEST_FAILED");
    expect(error.details).toEqual({ host: "api.example.com" });
    expect(error.cause).toBe(cause);
  });

  test("a throwing handler is a transport failure, not an exception", async () => {
    const context = createTestContext({
      http: () => {
        throw new Error("bug in the test double");
      },
    });
    expect(codeOf((await context.auth.fetch("https://a.test"))._unsafeUnwrapErr())).toBe(
      "NETWORK/REQUEST_FAILED",
    );
  });

  test("no handler: REQUEST_FAILED and no real request", async () => {
    const context = createTestContext();
    const error = (await context.auth.fetch("https://api.example.com/x"))._unsafeUnwrapErr();
    expect(codeOf(error)).toBe("NETWORK/REQUEST_FAILED");
    expect(context.captures.requests).toHaveLength(1);
    expect((await context.auth.fetch("not a url"))._unsafeUnwrapErr().details).toEqual({
      host: "host desconhecido",
    });
  });
});

describe("REQ-TKIT-05 / REQ-PORT-04..06 captures", () => {
  test("log calls in order with level, delivery, message and metadata", async () => {
    const { logger, captures } = createTestContext();
    logger.debug("d");
    logger.info("i", { a: 1 });
    logger.warn("w");
    logger.error("e");
    const critical = await logger.critical("c", { b: 2 });
    expect(critical.isOk()).toBe(true);
    expect(captures.logs).toEqual([
      { level: "debug", delivery: "fire-and-forget", message: "d" },
      { level: "info", delivery: "fire-and-forget", message: "i", metadata: { a: 1 } },
      { level: "warn", delivery: "fire-and-forget", message: "w" },
      { level: "error", delivery: "fire-and-forget", message: "e" },
      { level: "critical", delivery: "durable", message: "c", metadata: { b: 2 } },
    ]);
  });

  test("track and trackImmediate capture events", async () => {
    const { telemetry, captures } = createTestContext();
    expect(telemetry.track("skill.installed", { count: 2 })).toBeUndefined();
    telemetry.track("bare");
    expect((await telemetry.trackImmediate("now", { ok: true })).isOk()).toBe(true);
    expect((await telemetry.trackImmediate("bare-now")).isOk()).toBe(true);
    expect(captures.events).toEqual([
      { name: "skill.installed", delivery: "fire-and-forget", attributes: { count: 2 } },
      { name: "bare", delivery: "fire-and-forget", attributes: {} },
      { name: "now", delivery: "immediate", attributes: { ok: true } },
      { name: "bare-now", delivery: "immediate", attributes: {} },
    ]);
  });

  test("span passes Ok through and ends with status ok", async () => {
    const { telemetry, captures } = createTestContext();
    const result = await telemetry.span(
      "work",
      (span) => {
        span.setAttribute("items", 3);
        span.addEvent("halfway", { pct: 50 });
        span.addEvent("done");
        return okAsync(42);
      },
      { kind: "test" },
    );
    expect(result._unsafeUnwrap()).toBe(42);
    expect(captures.spans).toEqual([
      {
        id: "span-1",
        name: "work",
        parent: null,
        attributes: { kind: "test", items: 3 },
        events: [
          { name: "halfway", attributes: { pct: 50 } },
          { name: "done", attributes: {} },
        ],
        status: "ok",
        startedAt: FIXED_EPOCH,
        endedAt: FIXED_EPOCH + 1,
      },
    ]);
  });

  test("an Err passes through and marks the span with category and code", async () => {
    const { telemetry, captures } = createTestContext();
    const failure = cliError.notFound("SKILL_NOT_FOUND", "m");
    const result = await telemetry.span("lookup", () => errAsync(failure));
    expect(result._unsafeUnwrapErr()).toBe(failure);
    expect(captures.spans[0]).toMatchObject({
      status: "error",
      errorCategory: "NOT_FOUND",
      errorCode: "SKILL_NOT_FOUND",
      attributes: { "error.category": "NOT_FOUND", "error.code": "SKILL_NOT_FOUND" },
    });
  });

  test("nested spans are parented through AsyncLocalStorage, across async hops", async () => {
    const { telemetry, captures } = createTestContext();
    const result = await telemetry.span("a", () =>
      okAsync(1)
        .andThen(() => telemetry.span("b", () => errAsync(cliError.notFound("X", "m"))))
        .orElse(() => okAsync(0)),
    );
    await telemetry.span("sibling", () => okAsync(null));
    expect(result.isOk()).toBe(true);
    const [a, b, sibling] = captures.spans;
    expect(a?.parent).toBeNull();
    expect(b?.parent).toBe(a?.id);
    expect(b).toMatchObject({ status: "error", errorCode: "X" });
    expect(sibling?.parent).toBeNull();
    expect(captures.spans.map((span) => span.name)).toEqual(["a", "b", "sibling"]);
  });

  test("a synchronous throw inside fn ends the span as error and rethrows", () => {
    const { telemetry, captures } = createTestContext();
    expect(() =>
      telemetry.span("boom", () => {
        throw new Error("sync");
      }),
    ).toThrow("sync");
    expect(captures.spans[0]).toMatchObject({ status: "error" });
    expect(captures.spans[0]?.endedAt).toBeDefined();
  });

  test("an injected clock supplies the timestamps", async () => {
    let t = 100;
    const { telemetry, captures } = createTestContext({ clock: () => (t += 10) });
    await telemetry.span("x", () => okAsync(1));
    expect(captures.spans[0]).toMatchObject({ startedAt: 110, endedAt: 120 });
  });
});

describe("REQ-TKIT-02 ui recorded", () => {
  test("a progress of total 4 advanced twice and finished lists the start, two advances and the end", () => {
    const context = createTestContext();
    const progress = context.ui.progress({ total: 4, label: "baixando" });
    progress.advance();
    progress.advance();
    progress.done();
    expect(context.captures.ui).toEqual([
      { type: "progress.start", total: 4, label: "baixando" },
      { type: "progress.advance" },
      { type: "progress.advance" },
      { type: "progress.done" },
    ]);
  });

  test("a spinner is recorded in call order and nothing is written", () => {
    const context = createTestContext();
    const spinner = context.ui.spinner("lendo");
    spinner.succeed("lido");
    expect(context.captures.ui.map((event) => event.type)).toEqual([
      "spinner.start",
      "spinner.succeed",
    ]);
  });

  test("REQ-TKIT-03 denied spawn: CAPABILITY_DENIED", async () => {
    const context = createTestContext({ grantedPermissions: { spawn: [] }, process: () => ({}) });
    const result = await context.process.spawn("devin", []);
    expect(codeOf(result._unsafeUnwrapErr())).toBe("AUTH/CAPABILITY_DENIED");
    expect(context.captures.processes).toEqual([]);
  });

  test("REQ-TKIT-11 no handler: EXECUTABLE_NOT_FOUND", async () => {
    const context = createTestContext();
    const result = await context.process.spawn("devin", []);
    expect(codeOf(result._unsafeUnwrapErr())).toBe("NOT_FOUND/EXECUTABLE_NOT_FOUND");
    expect(context.captures.processes).toEqual([]);
  });
});
