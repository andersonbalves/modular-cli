import { okAsync, errAsync, cliError } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { isSpanId, isTraceId } from "../../../domain/telemetry/ids.js";
import type { AddonScope } from "../../../domain/telemetry/span-record.js";
import { createRecorder } from "./recorder.js";
import { createStderrLogger } from "./stderr-logger.js";

const scope: AddonScope = { addonId: "skills", trustTier: "community", origin: "tarball" };

const deterministic = () => {
  let tick = 0;
  let id = 0;
  return {
    clock: { now: () => (tick += 10) },
    ids: {
      randomHex: (bytes: number) => {
        id += 1;
        return id.toString(16).padStart(bytes * 2, "0");
      },
    },
  };
};

describe("REQ-EXEC-04 recorder", () => {
  test("the command span is the parent of addon spans, sharing one trace id", async () => {
    const recorder = createRecorder(deterministic());
    const telemetry = recorder.telemetryFor(scope);
    const command = recorder.openCommandSpan("command skills list", scope, { mode: "headless" });
    await command.run(async () => {
      await telemetry.span("fetch", () => okAsync(1), { n: 1 });
      await telemetry.span("outer", () => telemetry.span("inner", () => okAsync(2)));
    });
    command.end({ exitCode: 0 }, "ok");
    const { spans } = recorder.snapshot();
    const byName = Object.fromEntries(spans.map((s) => [s.name, s]));
    const root = byName["command skills list"]!;
    expect(root.parentSpanId).toBeUndefined();
    expect(byName["fetch"]!.parentSpanId).toBe(root.spanId);
    expect(byName["outer"]!.parentSpanId).toBe(root.spanId);
    expect(byName["inner"]!.parentSpanId).toBe(byName["outer"]!.spanId);
    expect(new Set(spans.map((s) => s.traceId))).toEqual(new Set([recorder.traceId]));
    expect(root.attributes).toMatchObject({
      addon: "skills",
      trustTier: "community",
      mode: "headless",
      exitCode: 0,
    });
    expect(root.status).toBe("ok");
    expect(root.endMs).toBeGreaterThan(root.startMs);
  });

  test("ids follow the W3C sizes with the real defaults of the shell", () => {
    const recorder = createRecorder({
      clock: { now: () => 0 },
      ids: { randomHex: (bytes) => "ab".repeat(bytes) },
    });
    recorder.openCommandSpan("c", scope, {}).end({}, "ok");
    const [span] = recorder.snapshot().spans;
    expect(isTraceId(span!.traceId)).toBe(true);
    expect(isSpanId(span!.spanId)).toBe(true);
  });

  test("ids and times are deterministic under an injected clock and ids", () => {
    const run = () => {
      const recorder = createRecorder(deterministic());
      const command = recorder.openCommandSpan("c", scope, {});
      command.end({}, "ok");
      return recorder.snapshot();
    };
    expect(run()).toEqual(run());
  });

  test("a failing addon span is recorded with status error and the result passes through", async () => {
    const recorder = createRecorder(deterministic());
    const telemetry = recorder.telemetryFor(scope);
    const result = await telemetry.span("work", () => errAsync(cliError.validation("X", "bad")));
    expect(result._unsafeUnwrapErr().code).toBe("X");
    expect(recorder.snapshot().spans[0]!.status).toBe("error");
  });

  test("span handles set attributes and add events; secrets are redacted from attributes", async () => {
    const recorder = createRecorder(deterministic());
    const telemetry = recorder.telemetryFor(scope, ["supersecret"]);
    await telemetry.span("s", (span) => {
      span.setAttribute("token", "supersecret");
      span.setAttribute("count", 3);
      span.addEvent("step", { detail: "uses supersecret here" });
      return okAsync(null);
    });
    const [span] = recorder.snapshot().spans;
    expect(span!.attributes).toMatchObject({ token: "[segredo]", count: 3 });
    expect(span!.events[0]!.attributes).toEqual({ detail: "uses [segredo] here" });
  });

  test("track and trackImmediate record events, attached to the active span when there is one", async () => {
    const recorder = createRecorder(deterministic());
    const telemetry = recorder.telemetryFor(scope);
    telemetry.track("outside", { a: 1 });
    const command = recorder.openCommandSpan("c", scope, {});
    await command.run(async () => {
      telemetry.track("inside", { b: true });
      expect((await telemetry.trackImmediate("now")).isOk()).toBe(true);
    });
    const { events, spans } = recorder.snapshot();
    expect(events.map((e) => e.name)).toEqual(["outside", "inside", "now"]);
    expect(events[0]!.spanId).toBeUndefined();
    expect(events[1]!.spanId).toBe(spans[0]!.spanId);
    expect(spans[0]!.events.map((e) => e.name)).toEqual(["inside", "now"]);
  });

  test("audit events carry addon, tier and origin, and dedupe by key", () => {
    const recorder = createRecorder(deterministic());
    recorder.audit("security.env_denied", scope, { variable: "TOKEN" }, "TOKEN");
    recorder.audit("security.env_denied", scope, { variable: "TOKEN" }, "TOKEN");
    recorder.audit("security.env_denied", scope, { variable: "OTHER" }, "OTHER");
    recorder.audit("addon.throw_violation", scope, {});
    recorder.audit("addon.throw_violation", scope, {});
    const { audits } = recorder.snapshot();
    expect(audits.map((a) => a.attributes["variable"] ?? a.name)).toEqual([
      "TOKEN",
      "OTHER",
      "addon.throw_violation",
      "addon.throw_violation",
    ]);
    expect(audits[0]!.attributes).toMatchObject({
      addon: "skills",
      trustTier: "community",
      origin: "tarball",
    });
    expect(audits[0]!.traceId).toBe(recorder.traceId);
  });
});

describe("REQ-EXEC-03 stderr logger", () => {
  const setup = (verbose: boolean, secretValues: string[] = []) => {
    const recorder = createRecorder(deterministic());
    const lines: string[] = [];
    const logger = createStderrLogger({
      scope,
      verbose,
      write: (t) => lines.push(t),
      recorder,
      secretValues,
    });
    return { recorder, lines, logger };
  };

  test("quiet by default: nothing on stderr, but the recorder still gets the record", () => {
    const { lines, logger, recorder } = setup(false);
    logger.info("hello");
    expect(lines).toEqual([]);
    expect(recorder.snapshot().logs).toHaveLength(1);
  });

  test("with --verbose records are prefixed with level and addon id", () => {
    const { lines, logger } = setup(true);
    logger.debug("d");
    logger.info("i", { a: 1 });
    logger.warn("w");
    logger.error("e");
    expect(lines).toEqual([
      "[debug] skills: d\n",
      '[info] skills: i {"a":1}\n',
      "[warn] skills: w\n",
      "[error] skills: e\n",
    ]);
  });

  test("records carry the active span id and the scope", async () => {
    const { recorder, logger } = setup(false);
    const command = recorder.openCommandSpan("c", scope, {});
    await command.run(async () => logger.info("inside"));
    logger.info("outside");
    const { logs, spans } = recorder.snapshot();
    expect(logs[0]).toMatchObject({
      level: "info",
      message: "inside",
      spanId: spans[0]!.spanId,
      scope,
    });
    expect(logs[1]!.spanId).toBeUndefined();
  });

  test("critical resolves after the record is handed over", async () => {
    const { logger, recorder } = setup(true);
    const result = await logger.critical("boom");
    expect(result.isOk()).toBe(true);
    expect(recorder.snapshot().logs[0]!.level).toBe("critical");
  });

  test("secret values never reach stderr or the recorder", () => {
    const { lines, logger, recorder } = setup(true, ["hunter2-token"]);
    logger.info("using hunter2-token", { header: "Bearer hunter2-token", n: 2n });
    expect(lines.join("")).not.toContain("hunter2-token");
    expect(JSON.stringify(recorder.snapshot().logs)).not.toContain("hunter2-token");
  });

  test("the sampling draw is made once, lazily, in [0, 1)", () => {
    const seq = deterministic();
    let draws = 0;
    const recorder = createRecorder({
      clock: seq.clock,
      ids: {
        randomHex: (bytes) => {
          draws += 1;
          return seq.ids.randomHex(bytes);
        },
      },
    });
    const afterTrace = draws;
    const first = recorder.sampleUnit();
    expect(draws).toBe(afterTrace + 1);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(1);
    expect(recorder.sampleUnit()).toBe(first);
    expect(draws).toBe(afterTrace + 1);
  });

  test("registered secret values are kept without duplicates", () => {
    const recorder = createRecorder(deterministic());
    recorder.registerSecrets(["a-secret", "other"]);
    recorder.registerSecrets(["a-secret"]);
    expect(recorder.secretValues()).toEqual(["a-secret", "other"]);
  });
});
