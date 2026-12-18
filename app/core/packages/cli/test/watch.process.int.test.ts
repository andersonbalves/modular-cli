import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const bin = join(fileURLToPath(new URL("..", import.meta.url)), "dist", "bin.js");

const addonSource = (word: string): string => `export default {
  id: "watched", name: "Watched", version: "1.0.0", apiVersion: 1, description: "temporary",
  commands: [{
    path: ["watched", "say"], summary: "Says ${word}",
    loadHeadless: async () => ({ execute: async () => ({
      isOk: () => true, isErr: () => false,
      value: { data: { word: "${word}" }, blocks: [{ kind: "text", text: "palavra: ${word}" }] },
    }) }),
  }, {
    path: ["watched", "hold"], summary: "Waits for cancellation",
    loadHeadless: async () => ({ execute: async (_input, context) => {
      context.logger.info("segurando");
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 20000);
        context.signal.addEventListener("abort", () => (clearTimeout(timer), resolve(undefined)), { once: true });
      });
      return { isOk: () => true, isErr: () => false, value: { data: { word: "late" } } };
    } }),
  }],
};
`;

let root: string;
let addon: string;
const children: ChildProcess[] = [];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "modular-cli-watch-"));
  addon = join(root, "addon");
  await mkdir(join(addon, "dist"), { recursive: true });
  await writeFile(
    join(addon, "package.json"),
    JSON.stringify({
      name: "@fixture/watched",
      version: "1.0.0",
      type: "module",
      exports: { ".": "./dist/index.js" },
    }),
  );
  await writeFile(join(addon, "dist", "index.js"), addonSource("um"));
});

afterEach(async () => {
  for (const child of children.splice(0)) {
    try {
      if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
  await rm(root, { recursive: true, force: true });
});

const start = (args: readonly string[], env: Record<string, string> = {}) => {
  // Own process group: `interrupt` signals the group, as Ctrl+C does for the foreground group of a terminal.
  const child = spawn(process.execPath, [bin, ...args], {
    detached: true,
    env: {
      PATH: process.env["PATH"] ?? "",
      MODULAR_CLI_HOME: join(root, "home"),
      MODULAR_CLI_DEV_ADDONS: addon,
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  const out = { stdout: "", stderr: "" };
  child.stdout.on("data", (c: Buffer) => (out.stdout += c.toString()));
  child.stderr.on("data", (c: Buffer) => (out.stderr += c.toString()));
  const exited = new Promise<number | null>((resolve) =>
    child.once("exit", (code) => resolve(code)),
  );
  const until = async (predicate: () => boolean, ms = 15_000): Promise<void> => {
    const end = Date.now() + ms;
    while (!predicate() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
    if (!predicate()) throw new Error(`timeout. stdout=${out.stdout} stderr=${out.stderr}`);
  };
  /** The supervisor is idle once the n-th run has reported its end; Ctrl+C before that is only recorded. */
  const idle = (runs: number): Promise<void> =>
    until(() => out.stderr.split("Aguardando alterações").length - 1 >= runs);
  const interrupt = (): void => {
    if (child.pid !== undefined) process.kill(-child.pid, "SIGINT");
  };
  return { child, out, exited, until, idle, interrupt };
};

describe("REQ-WATCH-01, -03, -04, -06, -08 with a real development Addon", () => {
  test("a rewritten build restarts the command and the new run sees the change", async () => {
    const run = start(["--watch", "watched", "say"]);
    await run.until(() => run.out.stdout.includes("palavra: um"));
    await run.until(() => run.out.stderr.includes("Aguardando alterações"));

    await writeFile(join(addon, "dist", "index.js"), addonSource("dois"));
    await run.until(() => run.out.stdout.includes("palavra: dois"));
    await run.idle(2);
    expect(run.out.stderr).toContain("Reiniciando o comando");

    run.child.kill("SIGINT");
    await expect(run.exited).resolves.toBe(0);
  }, 30_000);

  test("REQ-WATCH-08 a restart shows the changed command summary in the help", async () => {
    const run = start(["--watch", "watched", "--help"]);
    await run.until(() => run.out.stdout.includes("Says um"));
    await writeFile(join(addon, "dist", "index.js"), addonSource("dois"));
    await run.until(() => run.out.stdout.includes("Says dois"));
    await run.idle(2);
    run.child.kill("SIGINT");
    await run.exited;
  }, 30_000);

  test("with --json each run writes one envelope to stdout and the supervisor only writes to stderr", async () => {
    const run = start(["--watch", "watched", "say", "--json"]);
    await run.until(() => run.out.stdout.includes('"um"'));
    await run.until(() => run.out.stderr.includes("Aguardando alterações"));
    await writeFile(join(addon, "dist", "index.js"), addonSource("dois"));
    await run.until(() => run.out.stdout.includes('"dois"'));
    await run.idle(2);
    const lines = run.out.stdout.trim().split("\n");
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(JSON.parse(line)).toMatchObject({ ok: true });
    run.child.kill("SIGINT");
    await run.exited;
  }, 30_000);

  test("a broken build is shown as in a normal run and fixing it restarts the command", async () => {
    const run = start(["--watch", "watched", "say"]);
    await run.until(() => run.out.stdout.includes("palavra: um"));
    await writeFile(join(addon, "dist", "index.js"), "export default {{ not javascript");
    await run.until(() => /código [1-9]/u.test(run.out.stderr));
    await writeFile(join(addon, "dist", "index.js"), addonSource("tres"));
    await run.until(() => run.out.stdout.includes("palavra: tres"));
    await run.idle(3);
    run.child.kill("SIGINT");
    await expect(run.exited).resolves.toBe(0);
  }, 30_000);

  test("polling detects the change when MODULAR_CLI_WATCH_INTERVAL is set", async () => {
    const run = start(["--watch", "watched", "say"], { MODULAR_CLI_WATCH_INTERVAL: "200" });
    await run.until(() => run.out.stdout.includes("palavra: um"));
    await writeFile(join(addon, "dist", "index.js"), addonSource("poll"));
    await run.until(() => run.out.stdout.includes("palavra: poll"));
    await run.idle(2);
    run.child.kill("SIGINT");
    await run.exited;
  }, 30_000);
});

describe("REQ-WATCH-06 Ctrl+C with a real child", () => {
  test("Ctrl+C cancels the running command, the supervisor keeps waiting, and Ctrl+C then leaves with 0", async () => {
    const run = start(["--watch", "watched", "hold", "--verbose"]);
    await run.until(() => run.out.stderr.includes("segurando"));

    run.interrupt();
    await run.idle(1);
    expect(run.out.stderr).toContain("código 130");
    expect(run.child.exitCode).toBeNull();

    // Past the one-second double-press window, so this is a plain Ctrl+C while waiting.
    await new Promise((r) => setTimeout(r, 1_200));
    run.interrupt();
    await expect(run.exited).resolves.toBe(0);
  }, 30_000);

  test("a second Ctrl+C within one second ends the supervisor at once with 130", async () => {
    const run = start(["--watch", "watched", "hold", "--verbose"]);
    await run.until(() => run.out.stderr.includes("segurando"));

    run.interrupt();
    // Signals of one kind coalesce while pending, so the two presses need a gap; it stays well inside the window.
    await new Promise((r) => setTimeout(r, 200));
    run.interrupt();
    await expect(run.exited).resolves.toBe(130);
    expect(run.out.stderr).not.toContain("Reiniciando");
  }, 30_000);
});

describe("REQ-WATCH-05 guards", () => {
  test("CI fails with WATCH_IN_CI and exit 2 without starting a child", async () => {
    const run = start(["--watch", "watched", "say"], { CI: "true" });
    await expect(run.exited).resolves.toBe(2);
    expect(run.out.stderr).toContain("--watch não pode ser usado em CI.");
    expect(run.out.stdout).toBe("");
  });

  test("without a development directory it fails with NOTHING_TO_WATCH and exit 2", async () => {
    const run = start(["--watch", "watched", "say"], { MODULAR_CLI_DEV_ADDONS: "" });
    await expect(run.exited).resolves.toBe(2);
    expect(run.out.stderr).toContain("MODULAR_CLI_DEV_ADDONS");
  });
});
