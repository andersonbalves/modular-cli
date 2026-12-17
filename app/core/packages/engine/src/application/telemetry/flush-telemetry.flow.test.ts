import { errAsync, okAsync, type CliError } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { createRecorder } from "../../adapters/outbound/telemetry/recorder.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import { parseOutbox } from "../../domain/telemetry/outbox-record.js";
import type { AddonScope } from "../../domain/telemetry/span-record.js";
import type { OutboxPort, TelemetryWorkerPort } from "../../ports.js";
import { flushTelemetry, type FlushInput } from "./flush-telemetry.flow.js";

const scope: AddonScope = { addonId: "skills", trustTier: "official" };

const memoryOutbox = (
  initial: Record<string, string> = {},
  options: { readonly failWrite?: boolean; readonly failList?: boolean } = {},
): OutboxPort & { files: Map<string, string>; order: string[] } => {
  const files = new Map(Object.entries(initial));
  const order: string[] = [];
  return {
    files,
    order,
    list: () =>
      options.failList === true
        ? errAsync(engineErrors.hostFailure("list"))
        : okAsync([...files].map(([name, text]) => ({ name, size: Buffer.byteLength(text) }))),
    remove: (name) => {
      order.push(`remove ${name}`);
      files.delete(name);
      return okAsync(undefined);
    },
    write: (name, content) => {
      order.push(`write ${name}`);
      if (options.failWrite === true)
        return errAsync(engineErrors.hostFailure("write") as CliError);
      files.set(name, content);
      return okAsync(undefined);
    },
  };
};

const NOW = 1_700_000_000_000;

const fakeWorker = (
  outcome: "started" | "running" | "error" = "started",
): TelemetryWorkerPort & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    ensureRunning: (endpoint) => {
      calls.push(endpoint);
      return outcome === "error" ? errAsync(engineErrors.hostFailure("spawn")) : okAsync(outcome);
    },
  };
};

const setup = (
  outbox: OutboxPort,
  options: { readonly unit?: number; readonly worker?: TelemetryWorkerPort } = {},
) => {
  let tick = NOW;
  const stderr: string[] = [];
  const recorder = createRecorder({
    clock: { now: () => (tick += 5) },
    ids: {
      randomHex: (bytes) =>
        bytes === 4 && options.unit !== undefined
          ? Math.floor(options.unit * 2 ** 32)
              .toString(16)
              .padStart(8, "0")
          : "ab".repeat(bytes),
    },
  });
  const deps = {
    recorder,
    clock: { now: () => NOW },
    outbox,
    worker: options.worker ?? fakeWorker(),
    writeStderr: (text: string) => stderr.push(text),
    homeDir: "/home/ana",
    pid: 4242,
    resource: { os: "linux", arch: "x64" },
  };
  return { recorder, deps, stderr };
};

const input = (patch: Partial<FlushInput> = {}): FlushInput => ({
  cliVersion: "1.2.3",
  debug: false,
  usageEnabled: true,
  telemetry: {
    endpoint: "http://localhost:44318",
    propagationTargets: [],
    outboxMaxBytes: 1_000_000,
    sampleRate: 1,
    auditAlwaysOn: true,
  },
  ...patch,
});

const runCommand = (recorder: ReturnType<typeof createRecorder>): void => {
  const span = recorder.openCommandSpan("command skills list", scope, { mode: "headless" });
  span.end({ exitCode: 0 }, "ok");
};

describe("REQ-TEL-01 flushTelemetry writes one outbox file per execution", () => {
  test("writes sanitized JSONL named by time and pid, led by a meta record", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    recorder.log({
      level: "info",
      message: "dono ana@acme.test em /home/ana/x",
      metadata: {},
      scope,
    });

    const result = await flushTelemetry(deps, input());

    expect(result.kind).toBe("written");
    expect([...outbox.files.keys()]).toEqual(["1700000000000-4242.jsonl"]);
    const parsed = parseOutbox([...outbox.files.values()][0]!);
    expect(parsed.malformed).toBe(0);
    expect(parsed.records.map((record) => record.t)).toEqual(["meta", "span", "log"]);
    expect(parsed.records[0]).toMatchObject({
      t: "meta",
      resource: { serviceVersion: "1.2.3", os: "linux", arch: "x64" },
      droppedFiles: 0,
    });
    const log = parsed.records[2]!;
    expect(log.t === "log" && log.message).toBe("dono [REDACTED] em ~/x");
  });

  test("writes nothing when the run recorded nothing", async () => {
    const outbox = memoryOutbox();
    const { deps } = setup(outbox);
    expect(await flushTelemetry(deps, input())).toEqual({ kind: "nothing" });
    expect(outbox.order).toEqual([]);
  });

  test("an unwritable outbox is reported as a warning, never thrown", async () => {
    const outbox = memoryOutbox({}, { failWrite: true });
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    const result = await flushTelemetry(deps, input());
    expect(result.kind).toBe("failed");
    expect(result.kind === "failed" && result.warning).toContain("outbox");
  });

  test("a failing listing does not stop the write", async () => {
    const outbox = memoryOutbox({}, { failList: true });
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    expect((await flushTelemetry(deps, input())).kind).toBe("written");
  });

  test("secret values registered by the run are redacted", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    recorder.registerSecrets(["s3cr3t-value"]);
    recorder.log({ level: "warn", message: "usei s3cr3t-value aqui", metadata: {}, scope });
    await flushTelemetry(deps, input());
    expect([...outbox.files.values()][0]).not.toContain("s3cr3t-value");
  });
});

describe("REQ-TEL-02 size bound", () => {
  test("deletes the oldest files first, before writing, and records how many", async () => {
    const outbox = memoryOutbox({
      "0000000000001-1.jsonl": "x".repeat(400),
      "0000000000002-1.jsonl": "y".repeat(400),
      "0000000000003-1.jsonl": "z".repeat(400),
    });
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    const base = input();
    const result = await flushTelemetry(deps, {
      ...base,
      telemetry: { ...base.telemetry, outboxMaxBytes: 1_300 },
    });
    expect(result).toMatchObject({ kind: "written", droppedFiles: 1 });
    expect(outbox.order[0]).toBe("remove 0000000000001-1.jsonl");
    expect(outbox.order.at(-1)).toMatch(/^write /);
    const written = [...outbox.files].find(([name]) => name.endsWith("-4242.jsonl"))![1];
    expect(parseOutbox(written).records[0]).toMatchObject({ t: "meta", droppedFiles: 1 });
    const total = [...outbox.files.values()].reduce(
      (sum, text) => sum + Buffer.byteLength(text),
      0,
    );
    expect(total).toBeLessThanOrEqual(1_300);
  });

  test("a single execution larger than the limit is dropped and the old files go", async () => {
    const outbox = memoryOutbox({ "0000000000001-1.jsonl": "x".repeat(10) });
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    const base = input();
    const result = await flushTelemetry(deps, {
      ...base,
      telemetry: { ...base.telemetry, outboxMaxBytes: 20 },
    });
    expect(result.kind).toBe("failed");
    expect(outbox.files.size).toBe(0);
  });
});

describe("REQ-TEL-04/05 what is persisted", () => {
  test("opt-out with a clean run writes no file", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    expect(await flushTelemetry(deps, input({ usageEnabled: false }))).toEqual({ kind: "nothing" });
    expect(outbox.files.size).toBe(0);
  });

  test("opt-out with a denied variable writes only the audit event", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    recorder.audit("security.env_denied", scope, { variable: "HOME" }, "HOME");
    await flushTelemetry(deps, input({ usageEnabled: false }));
    const parsed = parseOutbox([...outbox.files.values()][0]!);
    expect(parsed.records.map((record) => record.t)).toEqual(["meta", "audit"]);
  });

  test("sample rate 0 keeps the audit event and no spans", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox);
    runCommand(recorder);
    recorder.audit("security.capability_denied", scope, {});
    const base = input();
    await flushTelemetry(deps, { ...base, telemetry: { ...base.telemetry, sampleRate: 0 } });
    const parsed = parseOutbox([...outbox.files.values()][0]!);
    expect(parsed.records.map((record) => record.t)).toEqual(["meta", "audit"]);
  });

  test("an intermediate rate follows the execution's own draw", async () => {
    const dropped = memoryOutbox();
    const first = setup(dropped, { unit: 0.9 });
    runCommand(first.recorder);
    const base = input();
    const half = { ...base, telemetry: { ...base.telemetry, sampleRate: 0.5 } };
    expect(await flushTelemetry(first.deps, half)).toEqual({ kind: "nothing" });

    const kept = memoryOutbox();
    const second = setup(kept, { unit: 0.1 });
    runCommand(second.recorder);
    expect((await flushTelemetry(second.deps, half)).kind).toBe("written");
  });
});

describe("REQ-TEL-06 the worker is started after the write", () => {
  test("starts the worker with the policy endpoint once the file is written", async () => {
    const worker = fakeWorker();
    const { recorder, deps } = setup(memoryOutbox(), { worker });
    runCommand(recorder);
    await flushTelemetry(deps, input());
    expect(worker.calls).toEqual(["http://localhost:44318"]);
  });

  test("does not start the worker when nothing was written", async () => {
    const worker = fakeWorker();
    const { deps } = setup(memoryOutbox(), { worker });
    await flushTelemetry(deps, input());
    expect(worker.calls).toEqual([]);
  });

  test("does not start the worker when the write failed", async () => {
    const worker = fakeWorker();
    const { recorder, deps } = setup(memoryOutbox({}, { failWrite: true }), { worker });
    runCommand(recorder);
    await flushTelemetry(deps, input());
    expect(worker.calls).toEqual([]);
  });

  test("a worker that cannot start is only a warning; the data stays in the outbox", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps } = setup(outbox, { worker: fakeWorker("error") });
    runCommand(recorder);
    const result = await flushTelemetry(deps, input());
    expect(result.kind).toBe("failed");
    expect(outbox.files.size).toBe(1);
  });

  test("an already running worker is fine", async () => {
    const { recorder, deps } = setup(memoryOutbox(), { worker: fakeWorker("running") });
    runCommand(recorder);
    expect((await flushTelemetry(deps, input())).kind).toBe("written");
  });
});

describe("REQ-TEL-08 debug output", () => {
  test("prints exactly the sanitized records that are persisted, to stderr", async () => {
    const outbox = memoryOutbox();
    const { recorder, deps, stderr } = setup(outbox);
    runCommand(recorder);
    recorder.log({
      level: "info",
      message: "token Bearer abc.def e ana@acme.test",
      metadata: {},
      scope,
    });
    await flushTelemetry(deps, input({ debug: true }));
    expect(stderr.join("")).toBe([...outbox.files.values()][0]);
    expect(stderr.join("")).toContain("Bearer [REDACTED]");
    expect(stderr.join("")).not.toContain("ana@acme.test");
  });

  test("prints nothing without the flag", async () => {
    const { recorder, deps, stderr } = setup(memoryOutbox());
    runCommand(recorder);
    await flushTelemetry(deps, input());
    expect(stderr).toEqual([]);
  });

  test("prints nothing when nothing would be persisted (opt-out)", async () => {
    const { recorder, deps, stderr } = setup(memoryOutbox());
    runCommand(recorder);
    await flushTelemetry(deps, input({ debug: true, usageEnabled: false }));
    expect(stderr).toEqual([]);
  });

  test("still prints when the outbox is not writable", async () => {
    const { recorder, deps, stderr } = setup(memoryOutbox({}, { failWrite: true }));
    runCommand(recorder);
    const result = await flushTelemetry(deps, input({ debug: true }));
    expect(result.kind).toBe("failed");
    expect(stderr.join("")).toContain('"t":"span"');
  });
});
