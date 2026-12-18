import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const cliDir = fileURLToPath(new URL("..", import.meta.url));
const bin = join(cliDir, "dist", "bin.js");
const probeDir = fileURLToPath(new URL("./fixtures/addons/probe", import.meta.url));

interface Finished {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
}

let home: string;
const children: ChildProcess[] = [];

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "modular-cli-bin-"));
});

afterEach(async () => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
  await rm(home, { recursive: true, force: true });
});

const start = (args: readonly string[], extraEnv: Record<string, string> = {}) => {
  const child = spawn(process.execPath, [bin, ...args], {
    env: {
      PATH: process.env["PATH"] ?? "",
      MODULAR_CLI_HOME: home,
      MODULAR_CLI_DEV_ADDONS: probeDir,
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  let stdout = "";
  let stderr = "";
  const waiters: { text: string; resolve: () => void }[] = [];
  child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
    for (const waiter of waiters.filter((w) => stderr.includes(w.text))) waiter.resolve();
  });
  const finished = new Promise<Finished>((resolve) =>
    child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr })),
  );
  const stderrContains = (text: string) =>
    new Promise<void>((resolve) => {
      if (stderr.includes(text)) resolve();
      else waiters.push({ text, resolve });
    });
  return { child, finished, stderrContains };
};

describe("modular-cli process: output and exit codes", () => {
  test("--version prints the version and exits 0", async () => {
    const result = await start(["--version"]).finished;
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  test("a headless command prints its message and exits 0", async () => {
    const result = await start(["probe", "ok"]).finished;
    expect(result).toMatchObject({ code: 0, stdout: "Olá, mundo.\n" });
  });

  test("--json prints exactly one envelope, even with discovery warnings on stderr", async () => {
    const result = await start(["probe", "ok", "--json"]).finished;
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      schemaVersion: 1,
      ok: true,
      data: { hello: "mundo" },
      message: "Olá, mundo.",
    });
  });

  test("a throwing addon becomes UNEXPECTED_FAILURE without leaking its message, exit 1", async () => {
    const result = await start(["probe", "throws", "--json"]).finished;
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: false,
      error: { category: "INTERNAL", code: "UNEXPECTED_FAILURE", source: "probe" },
    });
    expect(result.stdout + result.stderr).not.toContain("segredo interno");
  });

  test("a usage error is a PT-BR message on stderr and exit 2", async () => {
    const result = await start(["probe", "nope"]).finished;
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Comando desconhecido 'nope'.");
  });

  test("no arguments without a TTY prints help and exits 0", async () => {
    const result = await start([]).finished;
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Comandos:");
    expect(result.stdout).toContain("probe");
  });

  test("the command help shows the origin of a development addon", async () => {
    const result = await start(["probe", "ok", "--help"]).finished;
    expect(result.stdout).toContain("Origem: probe [community via local]");
  });
});

describe("REQ-CMD-09 cancellation", () => {
  test("the first SIGINT aborts the command, nothing is printed as success, exit 130", async () => {
    const run = start(["probe", "honors", "--verbose"]);
    await run.stderrContains("ready");
    run.child.kill("SIGINT");
    const result = await run.finished;
    expect(result.code).toBe(130);
    expect(result.stdout).toBe("");
    expect(result.stdout + result.stderr).not.toContain("SUCESSO TARDIO");
    expect(result.stderr).toContain("✖ [CANCELLED]");
  });

  test("with --json the cancellation is a failure envelope with exit 130", async () => {
    const run = start(["probe", "honors", "--verbose", "--json"]);
    await run.stderrContains("ready");
    run.child.kill("SIGINT");
    const result = await run.finished;
    expect(result.code).toBe(130);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: false,
      error: { category: "CANCELLED", code: "OPERATION_CANCELLED" },
    });
  });

  test("the second SIGINT exits immediately with 130, even if the command ignores the signal", async () => {
    const run = start(["probe", "stubborn", "--verbose"]);
    await run.stderrContains("ready");
    run.child.kill("SIGINT");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(run.child.exitCode).toBeNull();
    run.child.kill("SIGINT");
    const result = await run.finished;
    expect(result.code).toBe(130);
    expect(result.stdout).toBe("");
  });
});

describe("REQ-EXEC-07 host-level failures", () => {
  const hostCrash = pathToFileURL(
    fileURLToPath(new URL("./fixtures/host-crash.mjs", import.meta.url)),
  ).href;

  test("an unhandled rejection outside addon code is one host failure envelope, exit 1, no leaked message", async () => {
    const run = start(["probe", "stubborn", "--json"], { NODE_OPTIONS: `--import ${hostCrash}` });
    const result = await run.finished;
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      schemaVersion: 1,
      ok: false,
      error: {
        category: "INTERNAL",
        code: "UNEXPECTED_FAILURE",
        message: "Erro inesperado na CLI.",
        source: "host",
      },
    });
    expect(result.stdout + result.stderr).not.toContain("segredo do host");
  });

  test("without --json the same host failure is one PT-BR line on stderr, stdout empty, exit 1", async () => {
    const run = start(["probe", "stubborn"], { NODE_OPTIONS: `--import ${hostCrash}` });
    const result = await run.finished;
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("✖ [INTERNAL] Erro inesperado na CLI.\n");
  });
});
