import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { describe, expect, test } from "vitest";
import { projectRoot } from "./support.ts";

const run = promisify(execFile);

// Async on purpose: the test server below runs in this process and must keep answering.
const requireRegistry = async (registry: string) => {
  try {
    const { stdout, stderr } = await run(process.execPath, ["scripts/require-registry.ts"], {
      cwd: projectRoot,
      env: { ...process.env, MODULAR_CLI_REGISTRY: registry },
    });
    return { status: 0, output: `${stdout}${stderr}` };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { status: failure.code ?? 1, output: `${failure.stdout ?? ""}${failure.stderr ?? ""}` };
  }
};

describe("development workflow: local registry guard", () => {
  test("REQ-DEV-04 fails naming the command that starts the registry when it is not running", async () => {
    const result = await requireRegistry("http://127.0.0.1:9");
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("task registry:up");
    expect(result.output).toContain("http://127.0.0.1:9");
  });

  test("REQ-DEV-04 passes when the registry answers", async () => {
    const server = createServer((_request, response) => response.end("{}"));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as { port: number };
    try {
      expect((await requireRegistry(`http://127.0.0.1:${port}`)).status).toBe(0);
    } finally {
      server.close();
    }
  });
});
