import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

// REQ-CMD-10: the lazy-loading gate. Runs the built CLI with 20 installed addons and records every
// module it resolves, for `--help`, `--version`, a headless JSON command and a TUI command.

const cliDir = fileURLToPath(new URL("..", import.meta.url));
const bin = join(cliDir, "dist", "bin.js");
const recorder = fileURLToPath(new URL("./fixtures/record-loads.mjs", import.meta.url));
const ADDONS = 20;

const addonName = (index: number): string => `gate-${String(index).padStart(2, "0")}`;

const viewSource = (id: string): string => `
import { createElement, useEffect } from "react";
import { Text } from "@modular-cli/tui-components";

export const View = ({ onExit }) => {
  useEffect(() => { onExit(5); }, []);
  return createElement(Text, null, "view ${id}");
};
`;

// Like a real addon: the manifest module imports nothing; the view is loaded by `loadTui` only.
const addonSource = (id: string): string => `
export default {
  id: "${id}", name: "${id}", version: "1.0.0", apiVersion: 1, description: "Gate addon ${id}",
  commands: [{
    path: ["${id}", "run"], summary: "Runs",
    resolveMode: (_input, env) => (env.isTty && !env.isCi && !env.jsonOutput && !env.forceNoTui ? "tui" : "headless"),
    loadHeadless: async () => ({ execute: (_input, context) => {
      const progress = context.ui.progress({ total: 2, label: "gate" });
      progress.advance(2);
      progress.done();
      return { isOk: () => true, isErr: () => false, value: { data: { id: "${id}" }, blocks: [{ kind: "status", level: "success", text: "ok ${id}" }] } };
    } }),
    loadTui: async () => ({ View: (await import("./view.js")).View }),
  }],
};
`;

let home: string;
let addonsRoot: string;

const writeInstalled = async (): Promise<void> => {
  const generation = join(home, "addons", "generations", "1");
  const lock: Record<string, unknown> = { "": {} };
  const dependencies: Record<string, string> = {};
  for (let index = 1; index <= ADDONS; index += 1) {
    const id = addonName(index);
    const name = `@gate/${id}`;
    const directory = join(generation, "node_modules", name);
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, "package.json"),
      JSON.stringify({ name, version: "1.0.0", type: "module", exports: "./index.js" }),
    );
    await writeFile(join(directory, "index.js"), addonSource(id));
    await writeFile(join(directory, "view.js"), viewSource(id));
    dependencies[name] = "*";
    lock[`node_modules/${name}`] = {
      version: "1.0.0",
      resolved: `https://registry.example.test/${name}.tgz`,
      integrity: `sha512-${id}`,
    };
  }
  await writeFile(join(generation, "package.json"), JSON.stringify({ dependencies }));
  await writeFile(
    join(generation, "package-lock.json"),
    JSON.stringify({ lockfileVersion: 3, packages: lock }),
  );
  await writeFile(join(home, "addons", "current"), "1\n");
};

interface Run {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly loaded: readonly string[];
}

const run = async (
  args: readonly string[],
  extraEnv: Record<string, string> = {},
): Promise<Run> => {
  const out = join(home, `loads-${Math.random().toString(16).slice(2)}.json`);
  const child = spawn(process.execPath, ["--import", recorder, bin, ...args], {
    env: {
      PATH: process.env["PATH"] ?? "",
      MODULAR_CLI_HOME: home,
      RECORD_LOADS_TO: out,
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  const loaded = JSON.parse(await readFile(out, "utf8").catch(() => "[]")) as string[];
  return { code, stdout, stderr, loaded };
};

const mentions = (run: Run, fragment: string): string[] =>
  run.loaded.filter((url) => url.includes(fragment));
const addonUrls = (r: Run): string[] => mentions(r, "/node_modules/@gate/");
const uiUrls = (r: Run): string[] => [
  ...mentions(r, "/node_modules/react/"),
  ...mentions(r, "/node_modules/ink/"),
  ...mentions(r, "tui-components"),
  ...mentions(r, "/dist/tui/"),
];

// REQ-GATE-11: concrete adapters behind the deferred providers that bootstrap injects.
const providedAdapterUrls = (r: Run): string[] =>
  r.loaded.filter((url) =>
    /\/dist\/adapters\/outbound\/(?:registry\/|inspection\/manifest-inspector|filesystem\/scaffold-writer|auth\/session-port|self\/installation-port)/.test(
      url,
    ),
  );

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "modular-cli-gate-"));
  addonsRoot = join(home, "addons");
  await writeInstalled();
  // First run: builds the manifest cache by importing every addon manifest (REQ-DISC-04).
  const first = await run(["--version"]);
  expect(first.code).toBe(0);
  expect(await readFile(join(addonsRoot, "manifest-cache.json"), "utf8")).toContain(
    "@gate/gate-20",
  );
}, 120_000);

afterAll(async () => {
  await rm(home, { recursive: true, force: true });
});

describe("REQ-MCP-01 disabled prototype", () => {
  test.each([["--version"], ["--help"]])(
    "%s loads no MCP dependency and no experimental module",
    async (flag) => {
      const result = await run([flag]);
      expect(result.code).toBe(0);
      expect(mentions(result, "modelcontextprotocol")).toEqual([]);
      expect(mentions(result, "/experimental/")).toEqual([]);
    },
  );
});

describe("REQ-CMD-11 the supervisor loads no engine, react or ink", () => {
  // CI makes the supervisor refuse before it starts a child, so every load recorded is its own.
  test("--watch loads neither the engine nor the UI libraries, nor any addon", async () => {
    const result = await run(["--watch", "gate-01", "run"], { CI: "true" });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--watch não pode ser usado em CI.");
    expect(uiUrls(result)).toEqual([]);
    expect(addonUrls(result)).toEqual([]);
    expect(providedAdapterUrls(result)).toEqual([]);
    expect(mentions(result, "/packages/engine/")).toEqual([]);
    expect(mentions(result, "/node_modules/commander/")).toEqual([]);
    expect(mentions(result, "/bootstrap/watch-main.js")).not.toEqual([]);
    // The check above would pass trivially if engine files lived elsewhere: a normal run loads them.
    expect(mentions(await run(["--version"]), "/packages/engine/")).not.toEqual([]);
  });
});

describe("REQ-GATE-11 deferred providers", () => {
  test("a module command that needs an adapter loads it on use", async () => {
    const result = await run(["self", "status", "--json"]);
    expect(providedAdapterUrls(result).some((url) => url.includes("installation-port"))).toBe(true);
  });
});

describe("REQ-CMD-10 module-load gate (cache warm, 20 installed addons)", () => {
  test("--version loads no addon, no react, no ink, no tui-components, no tui layer", async () => {
    const result = await run(["--version"]);
    expect(result.code).toBe(0);
    expect(addonUrls(result)).toEqual([]);
    expect(uiUrls(result)).toEqual([]);
    expect(providedAdapterUrls(result)).toEqual([]);
    expect(mentions(result, "/node_modules/commander/")).not.toEqual([]);
  });

  test("--help lists all 20 addons without loading any of them or the UI libraries", async () => {
    const result = await run(["--help"]);
    expect(result.code).toBe(0);
    for (let index = 1; index <= ADDONS; index += 1)
      expect(result.stdout).toContain(addonName(index));
    expect(addonUrls(result)).toEqual([]);
    expect(uiUrls(result)).toEqual([]);
    expect(providedAdapterUrls(result)).toEqual([]);
  });

  test("a headless JSON command loads only the selected addon, and no UI library", async () => {
    const result = await run(["gate-07", "run", "--json"]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: true, data: { id: "gate-07" } });
    const addons = new Set(addonUrls(result).map((url) => /@gate\/(gate-\d+)/.exec(url)![1]));
    expect([...addons]).toEqual(["gate-07"]);
    expect(uiUrls(result)).toEqual([]);
  });

  test("REQ-PRES-06 a headless command with blocks and ui loads no react, ink or tui layer", async () => {
    const result = await run(["gate-05", "run"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toBe("✔ Sucesso: ok gate-05\n");
    expect(result.stderr).toBe("");
    expect(uiUrls(result)).toEqual([]);
    const addons = new Set(addonUrls(result).map((url) => /@gate\/(gate-\d+)/.exec(url)![1]));
    expect([...addons]).toEqual(["gate-05"]);
  });

  test("a TUI command (--simulate-tui) loads the selected addon and the UI libraries", async () => {
    const result = await run(["gate-03", "run", "--simulate-tui"]);
    expect(result.stderr).toBe("");
    expect(result.code).toBe(5);
    const addons = new Set(addonUrls(result).map((url) => /@gate\/(gate-\d+)/.exec(url)![1]));
    expect([...addons]).toEqual(["gate-03"]);
    expect(mentions(result, "/node_modules/react/")).not.toEqual([]);
    expect(mentions(result, "/node_modules/ink/")).not.toEqual([]);
    expect(mentions(result, "tui-components")).not.toEqual([]);
  });
});
