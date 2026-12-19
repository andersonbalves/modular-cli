import { describe, expect, test } from "vitest";
import { startNodeProcess } from "./node-process.js";

const base = { cwd: process.cwd(), env: process.env, graceMs: 200 };

describe("REQ-PORT-11 startNodeProcess", () => {
  test("a missing file reports its error code and starts nothing", async () => {
    const started = await startNodeProcess({ ...base, file: "/nao/existe/xyz", args: [] });
    expect(started).toEqual({ ok: false, code: "ENOENT" });
  });

  test("a real file starts, answers and exits with its code", async () => {
    const started = await startNodeProcess({
      ...base,
      file: process.execPath,
      args: ["-e", "process.stdout.write('ok'); process.exit(3)"],
    });
    if (!started.ok) throw new Error("did not start");
    let out = "";
    for await (const chunk of started.handle.stdout) out += new TextDecoder().decode(chunk);
    expect(out).toBe("ok");
    expect(await started.handle.exited).toEqual({ code: 3, signal: null });
  });

  test("a write to a child that already ended rejects instead of crashing the host", async () => {
    const started = await startNodeProcess({ ...base, file: process.execPath, args: ["-e", ""] });
    if (!started.ok) throw new Error("did not start");
    await started.handle.exited;
    await expect(started.handle.write(new Uint8Array([1]))).rejects.toBeDefined();
  });
});
