import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { planAddonScaffold } from "../domain/scaffold/plan-scaffold.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Writes the generated lint script next to the given sources and runs it as `pnpm run lint` would. */
const lint = (
  sources: Record<string, string>,
): { readonly status: number; readonly out: string } => {
  const root = mkdtempSync(join(tmpdir(), "scaffold-lint-"));
  roots.push(root);
  const script = planAddonScaffold({
    id: "my-tool",
    packageName: "@acme/addon-my-tool",
    description: "d",
    commandPrefix: "mytool",
    hostSdkVersion: "0.1.0",
  })
    ._unsafeUnwrap()
    .find((file) => file.path === "scripts/check-terminal-writes.mjs")!;
  for (const [path, content] of Object.entries({
    [script.path]: script.content,
    ...sources,
  })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  try {
    const out = execFileSync(process.execPath, ["scripts/check-terminal-writes.mjs"], {
      cwd: root,
      encoding: "utf8",
      stdio: "pipe",
    });
    return { status: 0, out };
  } catch (error) {
    const failure = error as { status: number; stderr: string };
    return { status: failure.status, out: failure.stderr };
  }
};

describe("REQ-SCAF-04 generated terminal-writes lint", () => {
  test("a headless file calling console.log fails the lint", () => {
    const result = lint({ "src/adapters/inbound/x.headless.ts": 'console.log("oi");\n' });
    expect(result.status).toBe(1);
    expect(result.out).toContain("src/adapters/inbound/x.headless.ts:1");
  });

  test("a headless file writing to process.stdout or process.stderr fails the lint", () => {
    expect(lint({ "src/a.ts": 'process.stdout.write("x");\n' }).status).toBe(1);
    expect(lint({ "src/b.ts": 'process . stderr . write("x");\n' }).status).toBe(1);
  });

  test("views, tests and clean code pass", () => {
    const result = lint({
      "src/tui/View.tsx": "console.log(1);\n",
      "src/index.test.ts": "console.log(1);\n",
      "src/domain/pure.ts": "export const one = 1;\n",
    });
    expect(result.status).toBe(0);
  });
});
