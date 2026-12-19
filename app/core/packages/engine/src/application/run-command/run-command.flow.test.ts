import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../test/support/fake-home.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { runCommand, type RunCommandDeps, type RunCommandInput } from "./run-command.flow.js";

const stop = vi.hoisted(() => vi.fn());
vi.mock("../../adapters/outbound/telemetry/fetch-instrumentation.js", () => ({
  installFetchInstrumentation: () => stop,
}));

const execute = vi.fn();
const manifest = (command: Record<string, unknown> = {}) => ({
  id: "demo",
  name: "Demo",
  version: "1.0.0",
  apiVersion: 1,
  description: "d",
  commands: [{ path: ["demo"], summary: "s", loadHeadless: async () => ({ execute }), ...command }],
});

const span = { run: <T>(fn: () => T) => fn(), end: vi.fn() };
const recorder = {
  registerSecrets: vi.fn(),
  audit: vi.fn(),
  telemetryFor: () => ({}),
  openCommandSpan: () => span,
};
const deps = (imported: unknown = okAsync(manifest()), tui = vi.fn()): RunCommandDeps =>
  ({
    importer: { importManifest: () => imported },
    home: fakeHome().home,
    recorder,
    tui: { run: tui },
    writeStderr: () => {},
    hostEnv: {},
    cwd: "/w",
    providers: {},
  }) as unknown as RunCommandDeps;

const input = (over: Partial<RunCommandInput> = {}): RunCommandInput =>
  ({
    boot: { policy: testPolicy, secrets: {}, addonSections: {}, settings: {} },
    source: {
      kind: "dev",
      packageName: "demo",
      addonId: "demo",
      trustTier: "community",
      effective: { auth: false, env: [] },
      aboveCeiling: ["env:X"],
      manifest: { configFields: [] },
    },
    commandPath: ["demo"],
    commandInput: { args: {}, options: {} },
    env: { isTty: false },
    verbose: false,
    theme: "dark",
    signal: new AbortController().signal,
    ...over,
  }) as unknown as RunCommandInput;

describe("REQ-EXEC run command", () => {
  test("runs the headless handler, closes the span and audits", async () => {
    execute.mockReturnValue(okAsync({ data: 1 }));
    const outcome = await runCommand(deps(), input());
    expect(outcome).toMatchObject({ kind: "output", source: "demo", exitCode: 0 });
    expect(span.end).toHaveBeenLastCalledWith({ exitCode: 0 }, "ok");
    expect(recorder.audit).toHaveBeenCalledWith(
      "security.permission_above_ceiling",
      expect.anything(),
      { permission: "env:X" },
      "env:X",
    );
    expect(stop).toHaveBeenCalled();
  });

  test("handler errors and throws become outcomes with their exit code", async () => {
    execute.mockReturnValue(errAsync(cliError.notFound("X", "m")));
    expect(await runCommand(deps(), input())).toMatchObject({ exitCode: 4 });
    execute.mockImplementation(() => {
      throw new Error("x");
    });
    expect(await runCommand(deps(), input())).toMatchObject({ exitCode: 1 });
    expect(span.end).toHaveBeenLastCalledWith(
      expect.objectContaining({ errorCategory: "INTERNAL" }),
      "error",
    );
  });

  test("a cancelled command never reports success", async () => {
    execute.mockReturnValue(okAsync({ data: 1 }));
    const controller = new AbortController();
    controller.abort();
    const outcome = await runCommand(deps(), input({ signal: controller.signal }));
    expect(outcome.exitCode).toBe(130);
  });

  test.each([
    ["the import fails", errAsync(cliError.internal("E", "x"))],
    ["the manifest is invalid", okAsync({})],
    ["the command is gone", okAsync(manifest({ path: ["other"] }))],
  ])("reports ADDON_LOAD_FAILED when %s", async (_name, imported) => {
    const outcome = await runCommand(deps(imported), input());
    expect(outcome.kind === "output" && outcome.result._unsafeUnwrapErr().code).toBe(
      "ADDON_LOAD_FAILED",
    );
  });

  test("runs a view through the TUI port when the command resolves to it", async () => {
    const view = () => null;
    const tui = vi.fn(async () => 3);
    const imported = okAsync(
      manifest({ resolveMode: () => "tui", loadTui: async () => ({ View: view }) }),
    );
    const outcome = await runCommand(
      deps(imported, tui),
      input({ env: { isTty: true, isCi: false, jsonOutput: false, forceNoTui: false } as never }),
    );
    expect(outcome).toEqual({ kind: "tui", source: "demo", exitCode: 3 });
    expect(tui).toHaveBeenCalledWith(
      expect.objectContaining({ view, theme: "dark", fullScreen: false }),
    );
  });

  test("REQ-ADDON-10 a module that asks for full screen is mounted full screen", async () => {
    const tui = vi.fn(async () => 0);
    const imported = okAsync(
      manifest({
        resolveMode: () => "tui",
        loadTui: async () => ({ View: () => null, fullScreen: true }),
      }),
    );
    await runCommand(
      deps(imported, tui),
      input({ env: { isTty: true, isCi: false, jsonOutput: false, forceNoTui: false } as never }),
    );
    expect(tui).toHaveBeenCalledWith(expect.objectContaining({ fullScreen: true }));
  });

  test("REQ-TUI-19 the command path reaches the TUI port for the Host header", async () => {
    const tui = vi.fn(async () => 0);
    const imported = okAsync(
      manifest({ resolveMode: () => "tui", loadTui: async () => ({ View: () => null }) }),
    );
    await runCommand(
      deps(imported, tui),
      input({
        env: { isTty: true, isCi: false, jsonOutput: false, forceNoTui: false } as never,
      }),
    );
    expect(tui).toHaveBeenCalledWith(expect.objectContaining({ commandPath: ["demo"] }));
  });
});
