import { describe, expect, test } from "vitest";
import { createProcessFake, type ProcessCapture } from "./process-fake.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

const make = (
  options: Partial<Parameters<typeof createProcessFake>[0]> = {},
  captures: ProcessCapture[] = [],
) => ({
  port: createProcessFake({ granted: ["devin"], handler: undefined, ...options }, captures),
  captures,
});

const collect = async (source: AsyncIterable<Uint8Array>): Promise<string> => {
  let text = "";
  for await (const chunk of source) text += dec.decode(chunk);
  return text;
};

describe("REQ-TKIT-11 simulated processes", () => {
  test("scripted echo process reads its own line back and records the spawn", async () => {
    const { port, captures } = make({
      handler: () => ({
        onStdin: (bytes, io) => {
          io.stdout(bytes);
        },
      }),
    });
    const handle = (await port.spawn("devin", ["acp"]))._unsafeUnwrap();
    const reading = collect(handle.stdout);
    await handle.write(enc.encode("oi\n"));
    handle.end();
    expect(await reading).toBe("oi\n");
    expect(await handle.exited).toEqual({ code: 0, signal: null });
    expect(captures).toEqual([{ executable: "devin", args: ["acp"], killed: false }]);
  });

  test("initial stdout, stderr lines and a scripted exit", async () => {
    const { port } = make({
      handler: () => ({ stdout: ["a", "b"], stderr: ["erro 1"], exit: { code: 3 } }),
    });
    const handle = (await port.spawn("devin", []))._unsafeUnwrap();
    const lines: string[] = [];
    for await (const line of handle.stderrLines) lines.push(line);
    expect(await collect(handle.stdout)).toBe("ab");
    expect(lines).toEqual(["erro 1"]);
    expect(await handle.exited).toEqual({ code: 3, signal: null });
  });

  test("no handler: EXECUTABLE_NOT_FOUND and nothing starts", async () => {
    const { port, captures } = make();
    const error = (await port.spawn("devin", []))._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("NOT_FOUND/EXECUTABLE_NOT_FOUND");
    expect(captures).toEqual([]);
  });

  test("not granted: CAPABILITY_DENIED naming the executable, handler not called", async () => {
    let called = false;
    const { port } = make({
      granted: [],
      handler: () => {
        called = true;
        return {};
      },
    });
    const error = (await port.spawn("devin", []))._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("AUTH/CAPABILITY_DENIED");
    expect(error.message).toContain("devin");
    expect(called).toBe(false);
  });

  test("an explicit path must have the granted file name", async () => {
    const { port } = make({ handler: () => ({}) });
    const error = (await port.spawn("devin", [], { path: "/opt/x/bash" }))._unsafeUnwrapErr();
    expect(error.code).toBe("CAPABILITY_DENIED");
  });

  test("a handler may answer with a spawn failure", async () => {
    const { port } = make({
      handler: () => ({ failure: "executableNotFound" as const }),
    });
    expect((await port.spawn("devin", []))._unsafeUnwrapErr().code).toBe("EXECUTABLE_NOT_FOUND");
  });

  test("kill is recorded and exited resolves with a signal", async () => {
    const { port, captures } = make({ handler: () => ({}) });
    const handle = (await port.spawn("devin", []))._unsafeUnwrap();
    handle.kill();
    handle.kill();
    expect(await handle.exited).toEqual({ code: null, signal: "SIGTERM" });
    expect(captures[0]?.killed).toBe(true);
    expect(await collect(handle.stdout)).toBe("");
  });

  test("abort signal kills the process", async () => {
    const { port } = make({ handler: () => ({}) });
    const controller = new AbortController();
    const handle = (await port.spawn("devin", [], { signal: controller.signal }))._unsafeUnwrap();
    controller.abort();
    expect((await handle.exited).signal).toBe("SIGTERM");
  });

  test("a granted wildcard allows every executable", async () => {
    const { port } = make({ granted: ["*"], handler: () => ({}) });
    expect((await port.spawn("anything", [])).isOk()).toBe(true);
  });
});
