import type { ProcessHandle } from "@modular-cli/sdk";
import { afterEach, describe, expect, test } from "vitest";
import { createRecorder } from "../../../adapters/outbound/telemetry/recorder.js";
import type { AddonScope } from "../../../domain/telemetry/span-record.js";
import { createRunProcesses, type RunProcesses } from "./spawn-process.flow.js";

const scope: AddonScope = { addonId: "wrapper", trustTier: "community" };
const decoder = new TextDecoder();

const open = (graceMs = 2000) => {
  let tick = 0;
  const recorder = createRecorder({
    clock: { now: () => (tick += 1) },
    ids: { randomHex: (bytes) => "b".repeat(bytes * 2) },
  });
  const processes = createRunProcesses({
    granted: ["node"],
    env: process.env,
    cwd: process.cwd(),
    recorder,
    scope,
    graceMs,
  });
  return { recorder, processes };
};

const read = async (stream: AsyncIterable<Uint8Array>): Promise<string> => {
  let text = "";
  for await (const chunk of stream) text += decoder.decode(chunk);
  return text;
};

const readLines = async (lines: AsyncIterable<string>): Promise<string[]> => {
  const all: string[] = [];
  for await (const line of lines) all.push(line);
  return all;
};

const firstChunk = async (stream: AsyncIterable<Uint8Array>): Promise<string> => {
  for await (const chunk of stream) return decoder.decode(chunk);
  return "";
};

const START_LONG = "setInterval(() => {}, 1000); console.log('ready')";
let open_: RunProcesses[] = [];
afterEach(async () => {
  await Promise.all(open_.map((entry) => entry.closeAll()));
  open_ = [];
});

const spawnNode = async (
  entry: ReturnType<typeof open>,
  script: string,
  options?: Parameters<RunProcesses["port"]["spawn"]>[2],
): Promise<ProcessHandle> => {
  open_.push(entry.processes);
  const spawned = await entry.processes.port.spawn("node", ["-e", script], options);
  return spawned._unsafeUnwrap();
};

describe("REQ-PORT-11 real children", () => {
  test("stdin reaches the child and its stdout comes back", async () => {
    const entry = open();
    const handle = await spawnNode(entry, "process.stdin.pipe(process.stdout)");
    await handle.write(new TextEncoder().encode("olá\n"));
    handle.end();
    expect(await read(handle.stdout)).toBe("olá\n");
    expect(await handle.exited).toEqual({ code: 0, signal: null });
  });

  test("stderr arrives line by line", async () => {
    const entry = open();
    const handle = await spawnNode(entry, "console.error('a'); console.error('b')");
    expect(await readLines(handle.stderrLines)).toEqual(["a", "b"]);
    await handle.exited;
  });

  test("a granted executable that is not on PATH is EXECUTABLE_NOT_FOUND", async () => {
    const processes = createRunProcesses({
      granted: ["nao-existe-xyz"],
      env: process.env,
      cwd: process.cwd(),
      recorder: open().recorder,
      scope,
    });
    const error = (await processes.port.spawn("nao-existe-xyz", []))._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("NOT_FOUND/EXECUTABLE_NOT_FOUND");
    expect(error.message).toContain("nao-existe-xyz");
  });
});

describe("REQ-PORT-12 children end with the command", () => {
  test("kill() ends the child with a termination signal", async () => {
    const handle = await spawnNode(open(), START_LONG);
    await firstChunk(handle.stdout);
    handle.kill();
    handle.kill();
    expect((await handle.exited).signal).toBe("SIGTERM");
  });

  test("aborting the signal kills the child", async () => {
    const controller = new AbortController();
    const handle = await spawnNode(open(), START_LONG, { signal: controller.signal });
    await firstChunk(handle.stdout);
    controller.abort();
    expect((await handle.exited).signal).toBe("SIGTERM");
  });

  test("a child that ignores SIGTERM is force-killed after the grace period", async () => {
    const handle = await spawnNode(open(300), `process.on('SIGTERM', () => {}); ${START_LONG}`);
    await firstChunk(handle.stdout);
    const started = Date.now();
    handle.kill();
    expect((await handle.exited).signal).toBe("SIGKILL");
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
  });

  test("closeAll leaves no child behind", async () => {
    const entry = open(300);
    const first = await spawnNode(entry, `process.on('SIGTERM', () => {}); ${START_LONG}`);
    const second = await spawnNode(entry, START_LONG);
    await Promise.all([firstChunk(first.stdout), firstChunk(second.stdout)]);
    await entry.processes.closeAll();
    expect((await first.exited).signal).toBe("SIGKILL");
    expect((await second.exited).signal).toBe("SIGTERM");
  });

  test("the span records the executable and the argument count, never the arguments", async () => {
    const entry = open();
    const span = entry.recorder.openCommandSpan("command x", scope, {});
    await span.run(async () => {
      const handle = await spawnNode(entry, "console.log('segredo-do-usuario')");
      await read(handle.stdout);
      await handle.exited;
    });
    span.end({}, "ok");
    const recorded = entry.recorder.snapshot().spans.find((s) => s.name === "spawn node");
    expect(recorded?.attributes).toMatchObject({ executable: "node", argCount: 2, exitCode: 0 });
    expect(JSON.stringify(recorded)).not.toContain("segredo-do-usuario");
    expect(JSON.stringify(recorded)).not.toContain("-e");
  });
});
