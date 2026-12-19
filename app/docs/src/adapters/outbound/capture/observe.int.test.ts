import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { plan, type Scenario } from "../../../domain/documentation/capture/scenario.ts";
import { captureProcess, scenarioEnvironment } from "./observe.ts";
import type { CaptureWorkspace } from "./prepare.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "observe-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const scenario = (): Scenario =>
  plan({
    version: 1,
    scenarios: [
      {
        id: "showcase-catalog",
        mode: "static",
        command: "modular-cli",
        argv: ["showcase", "catalog"],
        columns: 80,
        rows: 24,
        deadlineMs: 30_000,
        input: [],
        expected: ["Stack"],
        exitCode: 0,
      },
    ],
  })._unsafeUnwrap()[0]!;

// The adapter only needs `root`, `snapshot` and `environment`; the rest of the workspace is process control.
const workspace = () =>
  ({
    root,
    snapshot: join(root, "source"),
    environment: (extra: Record<string, string>) => ({ PATH: "/usr/bin", ...extra }),
  }) as unknown as CaptureWorkspace;

describe("scenarioEnvironment", () => {
  it("lets the Host see the Hello and Showcase Addons, chosen by the adapter", async () => {
    const env = await scenarioEnvironment(workspace(), scenario());
    expect(env.MODULAR_CLI_DEV_ADDONS?.split(",")).toEqual([
      join(root, "source/app/addons-examples/packages/hello"),
      join(root, "source/app/addons-examples/packages/showcase"),
    ]);
  });

  it("uses a fresh CLI home with telemetry off and never the developer's home", async () => {
    const env = await scenarioEnvironment(workspace(), scenario());
    expect(env.MODULAR_CLI_HOME?.startsWith(root)).toBe(true);
    expect(env.HOME?.startsWith(root)).toBe(true);
    expect(await readFile(join(env.MODULAR_CLI_HOME!, "config.yaml"), "utf8")).toContain(
      "enabled: false",
    );
  });

  it("cannot be steered by the scenario file: environment keys are rejected at planning", () => {
    const withEnv = {
      version: 1,
      scenarios: [{ ...scenario(), env: { MODULAR_CLI_DEV_ADDONS: "/tmp/evil" } }],
    };
    expect(plan(withEnv).isErr()).toBe(true);
  });
});

describe("captureProcess pauses", () => {
  // A stand-in CLI: prints a prompt, reads one key, prints it and exits 0.
  const FAKE = `process.stdout.write("pronto\\n"); process.stdin.setRawMode?.(true); process.stdin.once("data", (d) => { process.stdout.write("tecla:" + JSON.stringify(String(d)) + "\\n"); process.exit(0); });`;
  const run = async (pauseMs: number) => {
    const entry = join(root, "fake-cli.mjs");
    await writeFile(entry, FAKE);
    const base = scenario();
    const replay: Scenario = {
      ...base,
      id: "pause-check",
      mode: "replay",
      argv: ["x"],
      input: [{ after: "pronto", text: "q", pauseMs }],
      expected: ["pronto", "tecla"],
    };
    const started = performance.now();
    const recording = await captureProcess(
      entry,
      root,
      { PATH: process.env.PATH, NODE_ENV: "test" },
      replay,
      new AbortController().signal,
    );
    return { recording, took: performance.now() - started };
  };

  it("waits the requested time before writing the key, and records that wait in the cast", async () => {
    const { recording, took } = await run(700);
    expect(took).toBeGreaterThanOrEqual(700);
    const times = recording.events.map((event) => event[0]);
    const key = recording.events.findIndex((event) => event[2].includes("tecla"));
    expect(times[key]! - times[0]!).toBeGreaterThanOrEqual(0.6);
  });

  it("does not add a wait when none is requested", async () => {
    const { took } = await run(0);
    expect(took).toBeLessThan(700);
  });
});
