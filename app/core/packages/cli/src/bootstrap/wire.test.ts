import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createCli } from "./create-cli.js";
import { wire, type ProcessFacts } from "./wire.js";

// The TUI is loaded lazily and needs a terminal; the wiring only has to hand it the request.
vi.mock("../tui/launch-tui.js", () => ({
  launchGroupSelector: vi.fn(async (request: unknown) => ({ picked: request })),
  launchAddonView: vi.fn(async () => undefined),
}));

// Spy loaders behind the real deferred providers: any adapter load is counted. The positive case
// (a module command loads its adapter) runs against the built binary in module-load.gate.test.ts.
const providerLoads = vi.hoisted(() => ({ count: 0 }));
vi.mock("@modular-cli/engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@modular-cli/engine")>();
  const spy = (what: string) => async () => {
    providerLoads.count += 1;
    throw new Error(`adapter ${what} loaded`);
  };
  return {
    ...engine,
    createDeferredProviders: (options: Parameters<typeof engine.createDeferredProviders>[0]) =>
      engine.createDeferredProviders({
        ...options,
        loaders: {
          npm: spy("npm"),
          inspector: spy("inspector"),
          scaffold: spy("scaffold"),
          session: spy("session"),
          installation: spy("installation"),
        } as never,
      }),
  };
});

let home: string;

const facts = (overrides: Partial<ProcessFacts> = {}): ProcessFacts => ({
  env: { MODULAR_CLI_HOME: home },
  cwd: home,
  platform: "linux",
  userHome: home,
  version: "0.1.0",
  sdkVersion: "0.1.0",
  stdinIsTty: true,
  stdoutIsTty: false,
  stdout: vi.fn(),
  stderr: vi.fn(),
  ...overrides,
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "wire-test-"));
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
  vi.clearAllMocks();
});

describe("wire", () => {
  test("hands the process facts to the runtime unchanged", async () => {
    const stdout = vi.fn();
    const stderr = vi.fn();
    const runtime = await wire(facts({ stdout, stderr, stdinIsTty: false, stdoutIsTty: true }));

    expect(runtime.version).toBe("0.1.0");
    expect(runtime.sdkVersion).toBe("0.1.0");
    expect(runtime.cwd).toBe(home);
    expect(runtime.platform).toBe("linux");
    expect(runtime.env["MODULAR_CLI_HOME"]).toBe(home);
    expect(runtime.stdinIsTty).toBe(false);
    expect(runtime.stdoutIsTty).toBe(true);
    runtime.writers.stdout("out");
    runtime.writers.stderr("err");
    expect(stdout).toHaveBeenCalledWith("out");
    expect(stderr).toHaveBeenCalledWith("err");
  });

  test("hands the terminal facts that shape human output to the runtime (REQ-PRES-04)", async () => {
    const runtime = await wire(facts({ stdoutColumns: 120, stdoutColorDepth: 24 }));
    expect(runtime.stdoutColumns).toBe(120);
    expect(runtime.stdoutColorDepth).toBe(24);
    const bare = await wire(facts());
    expect(bare.stdoutColumns).toBeUndefined();
    expect(bare.stdoutColorDepth).toBeUndefined();
  });

  test("builds a real engine with the command surface entry points", async () => {
    const runtime = await wire(facts());
    expect(typeof runtime.engine.boot).toBe("function");
    expect(typeof runtime.engine.runCommand).toBe("function");
  });

  test("opens the group selector through the lazily loaded TUI", async () => {
    const runtime = await wire(facts());
    const { launchGroupSelector } = await import("../tui/launch-tui.js");
    const request = { title: "grupos" } as never;

    expect(runtime.openGroupSelector).toBeDefined();
    await expect(runtime.openGroupSelector?.(request)).resolves.toEqual({ picked: request });
    expect(launchGroupSelector).toHaveBeenCalledWith(request);
  });

  test("REQ-GATE-11 warm --help and --version never load a provided adapter", async () => {
    const signal = new AbortController().signal;
    const cli = createCli(await wire(facts()));
    expect(await cli.run(["--version"], signal)).toBe(0); // warms the manifest cache
    providerLoads.count = 0;

    expect(await cli.run(["--help"], signal)).toBe(0);
    expect(await cli.run(["--version"], signal)).toBe(0);
    expect(providerLoads.count).toBe(0);
  });

  test("runs with an explicit npm command when the process provides one", async () => {
    const npmCommand = { node: "/usr/bin/node", cli: "/usr/lib/npm-cli.js" };
    const runtime = await wire(facts({ npmCommand }));
    expect(runtime.engine).toBeDefined();
  });
});
