import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const exec = promisify(execFile);
const bin = join(fileURLToPath(new URL("..", import.meta.url)), "dist", "bin.js");
const preload = pathToFileURL(
  fileURLToPath(new URL("./fixtures/forbid-effects.mjs", import.meta.url)),
).href;

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "modular-cli-self-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const run = async (home: string, args: readonly string[]) => {
  try {
    const { stdout, stderr } = await exec(process.execPath, ["--import", preload, bin, ...args], {
      env: { PATH: process.env["PATH"] ?? "", HOME: root, MODULAR_CLI_HOME: home },
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
};

/** An installed addon named `doctor` whose module leaves a mark when imported. */
const homeWithAddon = async (): Promise<{ home: string; mark: string }> => {
  const home = join(root, "home");
  const mark = join(root, "imported");
  const generation = join(home, "addons", "generations", "1");
  const directory = join(generation, "node_modules", "addon-doctor");
  await mkdir(directory, { recursive: true });
  await mkdir(join(home, "locks"), { recursive: true });
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({ name: "addon-doctor", version: "1.0.0", type: "module", exports: "./i.js" }),
  );
  await writeFile(
    join(directory, "i.js"),
    `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(mark)}, "x"); export default {};`,
  );
  await writeFile(
    join(generation, "package.json"),
    JSON.stringify({ dependencies: { "addon-doctor": "1.0.0" } }),
  );
  await writeFile(
    join(generation, "package-lock.json"),
    JSON.stringify({ packages: { "node_modules/addon-doctor": { version: "1.0.0" } } }),
  );
  await writeFile(join(home, "addons", "current"), "1\n");
  const version = (await run(home, ["--version"])).stdout.trim();
  await writeFile(
    join(home, "addons", "manifest-cache.json"),
    JSON.stringify({
      schemaVersion: 1,
      cliVersion: version,
      entries: {
        "addon-doctor": {
          key: { version: "1.0.0" },
          status: "valid",
          manifest: {
            id: "doctor",
            apiVersion: 1,
            description: "Addon",
            commands: [{ path: ["doctor", "run"], summary: "Roda", args: [], options: [] }],
            permissions: {},
            configFields: [],
          },
        },
      },
    }),
  );
  return { home, mark };
};

const photograph = async (directory: string): Promise<readonly string[]> => {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .map((entry) => ({ path: join(entry.parentPath, entry.name), file: entry.isFile() }))
      .sort((a, b) => (a.path < b.path ? -1 : 1))
      .map(async ({ path, file }) => {
        const content = file ? await readFile(path, "utf8") : "";
        return `${relative(directory, path)}|${(await stat(path)).mtimeMs}|${content}`;
      }),
  );
};

const QUERIES = [
  ["self", "doctor"],
  ["self", "commands"],
  ["self", "describe", "doctor", "run"],
] as const;

describe("modular-cli process: read-only queries", () => {
  test("REQ-DIAG-01 REQ-DIAG-02 no write, import or network with a pending journal", async () => {
    const { home, mark } = await homeWithAddon();
    await rm(mark, { force: true });
    await writeFile(
      join(home, "locks", "addons.journal"),
      '{"schemaVersion":1,"operation":"install","kind":"staged","targetGeneration":2,"desiredState":{},"desiredCache":{"schemaVersion":1,"cliVersion":"0.1.0","entries":{}},"removeSecrets":[]}',
    );
    const before = await photograph(home);
    for (const query of QUERIES) {
      const result = await run(home, [...query, "--json"]);
      expect(result.stderr).toBe("");
      expect(result.code).toBe(query[1] === "describe" ? 4 : 0);
      expect(JSON.parse(result.stdout).schemaVersion).toBe(1);
    }
    expect(await photograph(home)).toEqual(before);
    await expect(stat(mark)).rejects.toThrow("ENOENT");
  });

  test("REQ-DIAG-02 an addon named doctor coexists with self doctor, without being imported", async () => {
    const { home, mark } = await homeWithAddon();
    await rm(mark, { force: true });
    const before = await photograph(home);
    const listed = JSON.parse((await run(home, ["self", "commands", "--json"])).stdout) as {
      data: { commands: { path: string[] }[] };
    };
    const paths = listed.data.commands.map((command) => command.path.join(" "));
    expect(paths).toContain("doctor run");
    expect(paths).toContain("self doctor");
    expect((await run(home, ["self", "describe", "doctor", "run"])).stdout).toContain("Roda");
    expect(await photograph(home)).toEqual(before);
    await expect(stat(mark)).rejects.toThrow("ENOENT");
  });

  test.skipIf(process.getuid?.() === 0)(
    "REQ-DIAG-01 an unreadable file exits 1 in human and JSON form",
    async () => {
      const { home } = await homeWithAddon();
      await chmod(join(home, "addons", "manifest-cache.json"), 0o000);
      const human = await run(home, ["self", "doctor"]);
      expect(human.code).toBe(1);
      expect(human.stderr).toContain("Falha no diagnóstico.");
      const json = await run(home, ["self", "doctor", "--json"]);
      expect(json.code).toBe(1);
      expect(JSON.parse(json.stdout).error).toMatchObject({
        category: "INTERNAL",
        code: "UNEXPECTED_FAILURE",
      });
    },
  );

  test("REQ-DIAG-01 an absent home is not created", async () => {
    const home = join(root, "absent");
    for (const query of QUERIES) await run(home, query);
    await expect(stat(home)).rejects.toThrow("ENOENT");
  });
});
