import { describe, expect, test, vi } from "vitest";
import type { NodeProcessStart } from "../../../adapters/outbound/process/node-process.js";
import { createRecorder } from "../../../adapters/outbound/telemetry/recorder.js";
import type { AddonScope } from "../../../domain/telemetry/span-record.js";
import { createRunProcesses } from "./spawn-process.flow.js";

const scope: AddonScope = { addonId: "wrapper", trustTier: "community" };

const recorder = () => {
  let tick = 0;
  return createRecorder({
    clock: { now: () => (tick += 1) },
    ids: { randomHex: (bytes) => "a".repeat(bytes * 2) },
  });
};

const fakeStart = (result: NodeProcessStart) => vi.fn(() => Promise.resolve(result));

describe("REQ-PORT-11 createRunProcesses authorization", () => {
  test("an ungranted executable is denied, nothing starts and one audit event is recorded per run", async () => {
    const rec = recorder();
    const start = fakeStart({ ok: false, code: "ENOENT" });
    const { port } = createRunProcesses({
      granted: ["devin"],
      env: {},
      cwd: "/w",
      recorder: rec,
      scope,
      start,
    });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const error = (await port.spawn("bash", []))._unsafeUnwrapErr();
      expect(`${error.category}/${error.code}`).toBe("AUTH/CAPABILITY_DENIED");
      expect(error.message).toContain("bash");
    }
    expect(start).not.toHaveBeenCalled();
    const denied = rec.snapshot().audits.filter((audit) => audit.name === "security.spawn_denied");
    expect(denied).toHaveLength(1);
    expect(denied[0]?.attributes).toMatchObject({ executable: "bash" });
  });

  test("an explicit path with another file name is denied", async () => {
    const start = fakeStart({ ok: false, code: "ENOENT" });
    const { port } = createRunProcesses({
      granted: ["devin"],
      env: {},
      cwd: "/w",
      recorder: recorder(),
      scope,
      start,
    });
    const error = (await port.spawn("devin", [], { path: "/opt/x/bash" }))._unsafeUnwrapErr();
    expect(error.code).toBe("CAPABILITY_DENIED");
    expect(start).not.toHaveBeenCalled();
  });

  test("a start failure with ENOENT is EXECUTABLE_NOT_FOUND, any other code is a start failure", async () => {
    const missing = createRunProcesses({
      granted: ["devin"],
      env: {},
      cwd: "/w",
      recorder: recorder(),
      scope,
      start: fakeStart({ ok: false, code: "ENOENT" }),
    });
    const byPath = (
      await missing.port.spawn("devin", [], { path: "/opt/devin" })
    )._unsafeUnwrapErr();
    expect(byPath.code).toBe("EXECUTABLE_NOT_FOUND");
    const broken = createRunProcesses({
      granted: ["devin"],
      env: {},
      cwd: "/w",
      recorder: recorder(),
      scope,
      start: fakeStart({ ok: false, code: "EACCES" }),
    });
    const other = (await broken.port.spawn("devin", [], { path: "/opt/devin" }))._unsafeUnwrapErr();
    expect(other.code).toBe("AGENT_START_FAILED");
  });

  test("without PATH the executable is not found and nothing starts", async () => {
    const start = fakeStart({ ok: false, code: "ENOENT" });
    const { port } = createRunProcesses({
      granted: ["devin"],
      env: {},
      cwd: "/w",
      recorder: recorder(),
      scope,
      start,
    });
    expect((await port.spawn("devin", []))._unsafeUnwrapErr().code).toBe("EXECUTABLE_NOT_FOUND");
    expect(start).not.toHaveBeenCalled();
  });
});
