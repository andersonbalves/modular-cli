import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { okAsync } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { createEngine, type EngineDeps } from "../src/create-engine.js";
import { createRecorder } from "../src/adapters/outbound/telemetry/recorder.js";
import { createDeferredProviders } from "../src/bootstrap/deferred-providers.js";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import {
  manifestSource,
  memoryAddonHome,
  memoryHome,
  memoryImporter,
  pkg,
  policySource,
} from "./support/memory-adapters.js";

const SRC = join(import.meta.dirname, "..", "src");

const filesUnder = (directory: string): string[] =>
  readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

describe("createEngine wires only the ports it is given", () => {
  const deps = (): EngineDeps => ({
    runtimeFacts: { sdkVersion: "0.1.0", nodeVersion: "26.0.0", platform: "linux" },
    policySource: policySource(testPolicy),
    home: memoryHome(),
    addonHome: memoryAddonHome([pkg("@acme/skills")]),
    importer: memoryImporter({ "/g/@acme/skills": manifestSource("skills") }),
    builtinManifests: {},
    recorder: createRecorder({
      clock: { now: () => 1 },
      ids: { randomHex: (b) => "cd".repeat(b) },
    }),
    tui: { run: async () => 0 },
    clock: { now: () => 1 },
    outbox: {
      list: () => okAsync([]),
      remove: () => okAsync(undefined),
      write: () => okAsync(undefined),
    },
    worker: { ensureRunning: () => okAsync("running") },
    homeDir: "/home/ana",
    nodePath: "/usr/bin/node",
    pid: 1,
    resource: { os: "linux", arch: "x64" },
    writeStderr: () => undefined,
    hostEnv: {},
    cwd: "/work",
    providers: createDeferredProviders(),
  });

  test("boot and runCommand work end to end with in-memory ports only", async () => {
    const engine = createEngine(deps());
    const booted = (
      await engine.boot({
        cliVersion: "0.1.0",
        sdkVersion: "0.1.0",
        platform: "linux",
        devDirectories: [],
        rebuildCache: false,
      })
    )._unsafeUnwrap();
    const source = booted.sources.find((s) => s.packageName === "@acme/skills")!;
    const outcome = await engine.runCommand({
      boot: booted,
      source,
      commandPath: ["skills", "list"],
      commandInput: { args: {}, options: {} },
      env: { isTty: false, isCi: true, jsonOutput: true, forceNoTui: false, simulateTui: false },
      verbose: false,
      theme: "dark",
      signal: new AbortController().signal,
    });
    expect(outcome).toMatchObject({ kind: "output", source: "skills" });
  });

  test("no file of the engine outside adapters/ touches `process`", () => {
    const offenders = filesUnder(SRC)
      .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => !relative(SRC, file).startsWith("adapters"))
      .filter((file) =>
        // The `process` key of the addon context and import paths are not the Node global.
        /\bprocess\b/.test(
          readFileSync(file, "utf8")
            .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
            .replace(/from\s+"[^"]*"/g, "")
            .replace(/\bprocess\s*:/g, ""),
        ),
      )
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  test("no file of the engine outside adapters/ imports the console or reads the clock directly", () => {
    const offenders = filesUnder(SRC)
      .filter(
        (file) =>
          /\.ts$/.test(file) &&
          !/\.test\.ts$/.test(file) &&
          !relative(SRC, file).startsWith("adapters"),
      )
      .filter((file) => /\bconsole\.|Date\.now\(|new Date\(\)/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });
});
