import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const run = promisify(execFile);
const cliDir = fileURLToPath(new URL("..", import.meta.url));
const runner = fileURLToPath(new URL("./fixtures/shared-instance-runner.mjs", import.meta.url));

const ADDON_SOURCE = `
import { createElement, useState } from "react";
import { Text, useTheme } from "@modular-cli/tui-components";

const View = () => {
  const [count] = useState(7);
  const theme = useTheme();
  return createElement(Text, null, "hooks ok " + count + " theme=" + theme.theme);
};

export default {
  id: "shared-view", name: "Shared view", version: "1.0.0", apiVersion: 1, description: "d",
  commands: [{
    path: ["shared-view", "show"], summary: "x",
    loadHeadless: async () => ({}), loadTui: async () => ({ View }),
  }],
};
`;

let root: string;
let entry: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "modular-cli-shared-"));
  const nodeModules = join(root, "node_modules");
  const addon = join(nodeModules, "@acme", "shared-view");
  await mkdir(addon, { recursive: true });
  await writeFile(
    join(addon, "package.json"),
    JSON.stringify({
      name: "@acme/shared-view",
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  );
  await writeFile(join(addon, "index.js"), ADDON_SOURCE);
  entry = join(addon, "index.js");
  // The addon bundles its own, second copy of react...
  await cp(await realpath(join(cliDir, "node_modules", "react")), join(nodeModules, "react"), {
    recursive: true,
    dereference: true,
  });
  // ...but finds the host's tui-components without any hook (so only `react` is duplicated).
  await mkdir(join(nodeModules, "@modular-cli"), { recursive: true });
  await symlink(
    await realpath(join(cliDir, "node_modules", "@modular-cli", "tui-components")),
    join(nodeModules, "@modular-cli", "tui-components"),
    "dir",
  );
});

afterEach(() => rm(root, { recursive: true, force: true }));

const render = (hooks: "on" | "off") =>
  run(process.execPath, [runner, entry, root, hooks], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });

describe("REQ-DISC-09 single instance of shared packages (integration)", () => {
  test("control: without the hooks, the addon's own react breaks hooks", async () => {
    const failure = await render("off").then(
      () => undefined,
      (error: { stderr: string }) => error,
    );
    expect(failure).toBeDefined();
    expect(failure!.stderr).toMatch(/Invalid hook call|Cannot read properties of null/);
  });

  test("with the hooks, a hook-based view renders with the host theme", async () => {
    const { stdout } = await render("on");
    expect(stdout).toContain("hooks ok 7 theme=light");
  });
});
