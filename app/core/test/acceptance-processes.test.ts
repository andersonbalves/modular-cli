import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  createProcessScope,
  disposeScenario,
  observe,
  type ProcessScope,
} from "../acceptance/steps/support/processes.ts";
import { excerpt } from "../acceptance/steps/support/redact.ts";

const scopes: ProcessScope[] = [];
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(scopes.splice(0).map((scope) => scope.dispose()));
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const newScope = (): ProcessScope => {
  const scope = createProcessScope();
  scopes.push(scope);
  return scope;
};

const node = (
  scope: ProcessScope,
  script: string,
  args: readonly string[] = [],
  env: Record<string, string> = {},
) => scope.start(process.execPath, ["-e", script, "--", ...args], env);

const HANG = "setInterval(() => {}, 1000);";

const failureOf = (wait: Promise<unknown>): Promise<string> =>
  wait.then(
    () => {
      throw new Error("a espera deveria falhar");
    },
    (error: Error) => error.message,
  );

describe("REQ-DEV-10 marker waits", () => {
  test("observation is pending, matched or failed", () => {
    const closed = { kind: "closed", code: 2, signal: null } as const;
    expect(observe("ma", undefined, "marker")).toBe("pending");
    expect(observe("marker", closed, "marker")).toBe("matched");
    expect(observe("ma", closed, "marker")).toBe("failed");
  });

  test("matches a marker split across chunks and keeps it after a failing exit", async () => {
    const child = node(
      newScope(),
      `process.stderr.write("mar"); setTimeout(() => { process.stderr.write("ker"); process.exitCode = 2; }, 50);`,
    );
    await child.stderrContains("marker");
    expect((await child.finished).code).toBe(2);
    await child.stderrContains("marker");
  });

  test("matches a marker whose multibyte character is split across chunks", async () => {
    const child = node(
      newScope(),
      `const bytes = Buffer.from("instalação"); process.stderr.write(bytes.subarray(0, 8));
       setTimeout(() => process.stderr.write(bytes.subarray(8)), 50);`,
    );
    await child.stderrContains("instalação");
  });

  test("an early exit fails current and late waiters with status and output", async () => {
    const child = node(newScope(), `process.stderr.write("quebrou"); process.exitCode = 2;`);
    const during = failureOf(child.stderrContains("marker"));
    await child.finished;
    const late = failureOf(child.stderrContains("marker"));

    for (const message of [await during, await late]) {
      expect(message).toContain("code=2");
      expect(message).toContain("quebrou");
      expect(message).not.toContain("process.exitCode");
    }
  });

  test("a missing executable fails promptly and closes", async () => {
    const child = newScope().start("modular-cli-inexistente", [], {});
    expect(await failureOf(child.stderrContains("marker"))).toContain("ENOENT");
    expect(await failureOf(child.finished)).toContain("modular-cli-inexistente");
    await child.closed;
  });

  test("a deadline rejects the waiter and disposal stops the child", async () => {
    const scope = newScope();
    const child = node(scope, HANG);
    expect(await failureOf(child.stderrContains("marker", 100))).toContain("100 ms");
    await scope.dispose();
    expect((await child.finished).signal).toBe("SIGKILL");
  });

  test("redacts credentials and bounds the excerpts", async () => {
    const child = node(
      newScope(),
      `const [, flag] = process.argv.slice(1);
       process.stderr.write("x".repeat(100_000));
       process.stderr.write([process.env.API_TOKEN, flag, "Authorization: Bearer canario-bearer",
         "password=canario-par", "https://u:canario-url@host/"].join(" "));
       process.exitCode = 1;`,
      ["--token", "canario-argumento"],
      { API_TOKEN: "canario-ambiente" },
    );
    const message = await failureOf(child.stderrContains("marker"));
    expect(message).not.toContain("canario");
    expect(message).toContain("[redigido]");
    expect(message.length).toBeLessThan(6000);
  });
});

describe("REQ-DEV-10 redaction", () => {
  test.each([
    "Authorization: Basic canario",
    '"authorization": "Basic canario"',
    "Authorization: token canario",
    "Authorization: Bearer canario",
    "--_authToken canario",
    "--api-key canario",
  ])("hides the credential in %s", (line) => {
    expect(excerpt(line, [])).not.toContain("canario");
  });

  test("keeps prose that only mentions a token", () => {
    expect(excerpt("o token expirou", [])).toBe("o token expirou");
  });
});

describe("REQ-DEV-10 scenario teardown", () => {
  test("survives repeated SIGINT and repeated disposal", async () => {
    const scope = newScope();
    const child = node(
      scope,
      `process.on("SIGINT", () => {}); process.stderr.write("pronto"); ${HANG}`,
    );
    await child.stderrContains("pronto");
    child.child.kill("SIGINT");
    child.child.kill("SIGINT");

    await Promise.all([scope.dispose(), scope.dispose()]);
    await scope.dispose();

    expect((await child.finished).signal).toBe("SIGKILL");
    expect(() => node(scope, HANG)).toThrow("encerrado");
  });

  test("a failing sibling keeps its error and the live one is closed before removal", async () => {
    const home = await mkdtemp(join(tmpdir(), "harness-home-"));
    directories.push(home);
    const scope = newScope();
    const failing = node(scope, `process.exitCode = 2;`);
    const live = node(scope, HANG);
    let liveClosed = false;
    void live.closed.then(() => (liveClosed = true));

    const message = await failureOf(
      Promise.all([failing.stderrContains("marker"), live.stderrContains("marker")]),
    );
    await disposeScenario(scope, [home]);

    expect(message).toContain("code=2");
    expect(liveClosed).toBe(true);
    expect(existsSync(home)).toBe(false);
  });

  test("removes a home that a detached grandchild is still writing into", async () => {
    const home = await mkdtemp(join(tmpdir(), "modular-cli-processes-"));
    directories.push(home);
    const scope = newScope();
    // Stands for the telemetry worker: detached, unknown to the scope and writing for a while.
    const writer = `const fs = require("node:fs"); const end = Date.now() + 600; let n = 0;
      process.stdout.write("pronto");
      while (Date.now() < end) { try { fs.writeFileSync(process.argv[1] + "/" + n++, ""); } catch {} }`;
    const child = node(
      scope,
      `const worker = require("node:child_process").spawn(process.execPath,
         ["-e", ${JSON.stringify(writer)}, ${JSON.stringify(home)}],
         { detached: true, stdio: ["ignore", "pipe", "ignore"] });
       worker.stdout.once("data", () => { process.stderr.write("pronto"); process.exit(0); });`,
    );
    await child.finished;

    await disposeScenario(scope, [home]);

    expect(existsSync(home)).toBe(false);
  });

  test("does not wait forever for a grandchild that holds the pipes", async () => {
    const scope = newScope();
    const child = node(
      scope,
      `require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 8000)"],
         { stdio: "inherit" }); process.stderr.write("pronto"); ${HANG}`,
    );
    await child.stderrContains("pronto");
    await scope.dispose();
    await child.closed;
  });
});
