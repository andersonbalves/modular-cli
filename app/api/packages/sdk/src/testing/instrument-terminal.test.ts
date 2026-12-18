import { describe, expect, test } from "vitest";
import { captureTerminalWrites } from "./instrument-terminal.js";

describe("REQ-TKIT-08 terminal write capture", () => {
  test("counts writes to stdout, stderr and console without letting them through", async () => {
    const seen: string[] = [];
    const realStdout = process.stdout.write;
    const realLog = console.log;
    const { value, writes } = await captureTerminalWrites(async () => {
      process.stdout.write("a");
      process.stderr.write("b");
      console.log("c");
      console.warn("d");
      console.error("e");
      console.info("f");
      console.debug("g");
      seen.push("ran");
      return 42;
    });
    expect(value).toBe(42);
    expect(writes).toBe(7);
    expect(seen).toEqual(["ran"]);
    expect(process.stdout.write).toBe(realStdout);
    expect(console.log).toBe(realLog);
  });

  test("a stream write callback is still called", async () => {
    let called = false;
    await captureTerminalWrites(async () => {
      process.stdout.write("x", () => {
        called = true;
      });
    });
    expect(called).toBe(true);
  });

  test("no writes counts zero, and everything is restored when the work throws", async () => {
    const realStderr = process.stderr.write;
    expect((await captureTerminalWrites(async () => 1)).writes).toBe(0);
    await expect(
      captureTerminalWrites(async () => {
        console.log("x");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(process.stderr.write).toBe(realStderr);
  });
});
