import { okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { createEngine, type EngineDeps } from "./create-engine.js";

const flows = vi.hoisted(() => ({
  boot: vi.fn(),
  runCommand: vi.fn(),
  hostQuery: vi.fn(),
  flushTelemetry: vi.fn(),
}));
vi.mock("./application/boot/boot.flow.js", () => flows);
vi.mock("./application/run-command/run-command.flow.js", () => flows);
vi.mock("./application/diagnostics/query/diagnostics-query.flow.js", () => flows);
vi.mock("./application/telemetry/flush-telemetry.flow.js", () => flows);

const deps = {} as EngineDeps;

describe("engine composition", () => {
  test("passes its dependencies to each flow", async () => {
    flows.hostQuery.mockReturnValue(okAsync("out"));
    const engine = createEngine(deps);
    engine.boot("in" as never);
    expect(flows.boot).toHaveBeenCalledWith(deps, "in");
    expect((await engine.hostQuery("q" as never))._unsafeUnwrap()).toBe("out");
    await engine.runCommand("run" as never);
    const runDeps = flows.runCommand.mock.calls[0]?.[0];
    await runDeps.queries("1.0.0").run("doctor");
    expect(flows.hostQuery).toHaveBeenLastCalledWith(deps, {
      query: "doctor",
      cliVersion: "1.0.0",
    });
  });

  test("flushes with the booted settings", async () => {
    await createEngine(deps).flushTelemetry({
      cliVersion: "1",
      settings: { telemetryEnabled: false },
      policy: { telemetry: "t" },
    } as never);
    expect(flows.flushTelemetry).toHaveBeenCalledWith(deps, {
      cliVersion: "1",
      usageEnabled: false,
      telemetry: "t",
      debug: false,
    });
  });
});
