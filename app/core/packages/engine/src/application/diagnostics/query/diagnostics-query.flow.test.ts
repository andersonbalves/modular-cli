import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { ok } from "@modular-cli/sdk";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createFsCliHome } from "../../../adapters/outbound/filesystem/fs-cli-home.js";
import { pendingJournal, snapshotOf } from "../../../domain/diagnostics/snapshot-fixtures.js";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import { testPolicy } from "../../../domain/policy/policy-fixtures.js";
import { hostQuery, type HostQueryDeps } from "./diagnostics-query.flow.js";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "modular-cli-query-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const put = async (path: string, content: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
};

/** A home with one installed addon, a corrupt cache and a pending journal. */
const damagedHome = async (home: string): Promise<void> => {
  const paths = homePathsOf(home);
  const { files } = snapshotOf([{ name: "alpha" }]);
  await put(paths.currentPointer, files.pointer!);
  await put(join(paths.generationsDir, "1", "package.json"), files.packageJson!);
  await put(join(paths.generationsDir, "1", "package-lock.json"), files.lockfile!);
  await put(paths.addonsStateFile, files.state!);
  await put(paths.manifestCache, "{");
  await put(join(paths.locksDir, "addons.journal"), pendingJournal);
  await put(paths.secretsFile, '{"token":"secret-canary"}');
};

/** Every entry under `directory`, with content and modification time. */
const photograph = async (directory: string): Promise<readonly string[]> => {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .map((entry) => ({ path: join(entry.parentPath, entry.name), file: entry.isFile() }))
      .sort((a, b) => (a.path < b.path ? -1 : 1))
      .map(async ({ path, file }) => {
        const { mtimeMs, mode } = await stat(path);
        const content = file ? await readFile(path, "utf8") : "";
        return `${relative(directory, path)}|${mode}|${mtimeMs}|${content}`;
      }),
  );
};

const depsFor = (home: string): HostQueryDeps => ({
  policySource: { load: () => ok(testPolicy) },
  home: createFsCliHome(homePathsOf(home), { now: () => 0 }),
  builtinManifests: {},
  hostEnv: {},
  homeDir: root,
  nodePath: join(root, "node", "bin", "node"),
  runtimeFacts: { sdkVersion: "0.1.0", nodeVersion: "26.0.0", platform: "linux" },
});
const run = (home: string, query: Parameters<typeof hostQuery>[1]["query"]) =>
  hostQuery(depsFor(home), { query, cliVersion: "1.0.0" });

describe("host query flow", () => {
  test("REQ-DIAG-01 a damaged home is flagged and left byte-identical", async () => {
    const home = join(root, "home");
    await damagedHome(home);
    const before = await photograph(home);
    for (const query of [
      { kind: "doctor" },
      { kind: "commands" },
      { kind: "describe", path: ["alpha", "run"] },
    ] as const) {
      const result = await run(home, query);
      expect(JSON.stringify(result)).not.toContain("secret-canary");
    }
    const report = (await run(home, { kind: "doctor" }))._unsafeUnwrap();
    expect(JSON.stringify(report.blocks)).toContain("O cache de manifestos é inválido.");
    expect(JSON.stringify(report.blocks)).toContain("Uma operação de addons foi interrompida.");
    expect(await photograph(home)).toEqual(before);
  });

  test("REQ-DIAG-01 an absent home stays absent", async () => {
    const home = join(root, "absent");
    expect((await run(home, { kind: "doctor" })).isOk()).toBe(true);
    expect((await run(home, { kind: "commands" })).isOk()).toBe(true);
    await expect(stat(home)).rejects.toThrow("ENOENT");
  });

  test.skipIf(process.getuid?.() === 0)(
    "REQ-DIAG-01 an unreadable file is INTERNAL/UNEXPECTED_FAILURE",
    async () => {
      const home = join(root, "home");
      await damagedHome(home);
      await chmod(homePathsOf(home).addonsStateFile, 0o000);
      const error = (await run(home, { kind: "doctor" }))._unsafeUnwrapErr();
      expect(error).toMatchObject({ category: "INTERNAL", code: "UNEXPECTED_FAILURE" });
      expect(error.message).toBe("Falha no diagnóstico.");
    },
  );

  test("REQ-DIAG-01 registries come from the global file and scoped variables too", async () => {
    await put(join(root, "node", "etc", "npmrc"), "registry=http://global.acme.test/\n");
    const report = await hostQuery(
      {
        ...depsFor(join(root, "home")),
        hostEnv: { "npm_config_@acme:registry": "http://scoped.acme.test/" },
      },
      { query: { kind: "doctor" }, cliVersion: "1.0.0" },
    );
    const text = JSON.stringify(report._unsafeUnwrap().blocks);
    expect(text).toContain("default: global.acme.test");
    expect(text).toContain("@acme: scoped.acme.test");
  });

  test("REQ-DIAG-02 an absent path is NOT_FOUND/COMMAND_NOT_FOUND", async () => {
    const error = (
      await run(join(root, "home"), { kind: "describe", path: ["nope"] })
    )._unsafeUnwrapErr();
    expect(error).toMatchObject({ category: "NOT_FOUND", code: "COMMAND_NOT_FOUND" });
  });
});
