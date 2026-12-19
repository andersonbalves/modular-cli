import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

// REQ-DEV-12: while a development link is active, a linked package that carries its own copy of
// react still renders with the Host's single instance, through the development entry.

const cliDir = fileURLToPath(new URL("..", import.meta.url));
const binDev = join(cliDir, "dev", "bin-dev.mjs");
const recorder = fileURLToPath(new URL("./fixtures/record-loads.mjs", import.meta.url));

let repo: string;
let home: string;
let addon: string;
let ownReact: string;

const LINKED_COMPONENT = `
import { createElement, useEffect, useState } from "react";
import { Text } from "ink";
export const Linked = ({ onExit }) => {
  const [count] = useState(3);
  useEffect(() => { onExit(0); }, []);
  return createElement(Text, null, "linked ok " + count);
};
`;

const addonSource = (linkedUrl: string): string => `
import { createElement } from "react";
import { Linked } from ${JSON.stringify(linkedUrl)};
export default {
  id: "linked", name: "Linked", version: "1.0.0", apiVersion: 1, description: "uses a linked component",
  commands: [{
    path: ["linked", "show"], summary: "Shows the linked component",
    resolveMode: () => "tui",
    loadTui: async () => ({ View: ({ onExit }) => createElement(Linked, { onExit }) }),
  }],
};
`;

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "modular-cli-dev-entry-"));
  home = join(repo, "home");
  addon = join(repo, "addon");
  const linked = join(repo, "app", "api", "packages", "tui-components");
  await mkdir(join(linked, "node_modules"), { recursive: true });
  await mkdir(addon, { recursive: true });
  await writeFile(
    join(linked, "package.json"),
    JSON.stringify({
      name: "@modular-cli/tui-components",
      version: "0.0.0",
      type: "module",
      exports: "./index.js",
    }),
  );
  await writeFile(join(linked, "index.js"), LINKED_COMPONENT);
  // The linked package carries its own, second copy of react (as it would in app/api).
  ownReact = join(linked, "node_modules", "react");
  await cp(await realpath(join(cliDir, "node_modules", "react")), ownReact, {
    recursive: true,
    dereference: true,
  });
  await writeFile(
    join(addon, "package.json"),
    JSON.stringify({
      name: "@fixture/linked",
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  );
  await writeFile(join(addon, "index.js"), addonSource(`file://${join(linked, "index.js")}`));
});

afterEach(() => rm(repo, { recursive: true, force: true }));

const show = async (linked: boolean) => {
  if (linked) {
    await mkdir(join(repo, ".user"), { recursive: true });
    await writeFile(
      join(repo, ".user", "dev-link.json"),
      JSON.stringify({
        version: 1,
        packages: ["@modular-cli/tui-components"],
        projects: { "app/core": {} },
      }),
    );
  }
  const out = join(repo, "loads.json");
  const child = spawn(
    process.execPath,
    ["--import", recorder, binDev, "linked", "show", "--simulate-tui"],
    {
      env: {
        PATH: process.env["PATH"] ?? "",
        MODULAR_CLI_HOME: home,
        MODULAR_CLI_DEV_ADDONS: addon,
        MODULAR_CLI_DEV_REPO_ROOT: repo,
        RECORD_LOADS_TO: out,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (c: Buffer) => (stdout += c.toString()));
  child.stderr.on("data", (c: Buffer) => (stderr += c.toString()));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  const loaded = JSON.parse(await readFile(out, "utf8").catch(() => "[]")) as string[];
  return { code, stdout, stderr, loaded };
};

describe("REQ-DEV-12 one instance while linked (integration)", () => {
  test("without an active link, a package the addon imports from outside node_modules is still guarded (REQ-DISC-09)", async () => {
    // A workspace link resolves the package to its own directory, which the hooks guard from the
    // addon's import; the link is what covers the Host's own imports of linked packages.
    const result = await show(false);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("linked ok 3");
    expect(result.code).toBe(0);
  });

  test("with the link recorded the component renders with hooks and loads one react", async () => {
    const result = await show(true);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("linked ok 3");
    expect(result.code).toBe(0);
    const reactLoads = result.loaded.filter((url) => url.includes("/node_modules/react/"));
    expect(reactLoads).not.toEqual([]);
    expect(reactLoads.filter((url) => url.includes(repo))).toEqual([]);
  });
});
