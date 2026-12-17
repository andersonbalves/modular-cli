import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runBin, stageFile } from "./support.ts";

const NAMESPACE = "typecheck-coverage";
const mirror = join(projectRoot, "test", "gates", ".scratch", NAMESPACE);

const OUTSIDE_PRODUCTION = [
  "packages/pkg/test/package.ts",
  "packages/pkg/test/support/helper.ts",
  "packages/pkg/src/view.test.tsx",
  "packages/modules/mod/test/nested.ts",
  "packages/pkg/test/fixtures/writer.mts",
  "acceptance/steps/step.ts",
  "acceptance/steps/support/world.ts",
];

beforeAll(() => clearScratch(NAMESPACE));
afterAll(() => clearScratch(NAMESPACE));

const script = (
  JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8")) as {
    scripts: { typecheck: string };
  }
).scripts.typecheck;

describe("REQ-GATE-10 core test type coverage", () => {
  test("the typecheck script reports type errors in tests, TSX, helpers and steps", () => {
    for (const config of ["tsconfig.json", "tsconfig.base.json", "acceptance/tsconfig.json"]) {
      const source = join(projectRoot, config);
      if (existsSync(source)) cpSync(source, join(mirror, config), { recursive: true });
    }
    for (const file of OUTSIDE_PRODUCTION) {
      stageFile(`${NAMESPACE}/${file}`, `export const wrong: string = 1;\n`);
    }

    // Each command runs on its own: `&&` would hide the errors of the later projects.
    const results = script.split("&&").map((command) =>
      spawnSync(command.trim(), {
        cwd: mirror,
        shell: true,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${join(projectRoot, "node_modules", ".bin")}${delimiter}${process.env["PATH"]}`,
        },
      }),
    );
    const output = results.map((result) => `${result.stdout}${result.stderr}`).join("\n");

    expect(results.every((result) => result.status !== 0)).toBe(true);
    for (const file of OUTSIDE_PRODUCTION) {
      const local = file.replace(/^acceptance\//, "");
      expect(output, file).toMatch(new RegExp(`${local}[(:]1[,:]\\d+.*TS2322`));
    }
  }, 60_000);

  test("the pre-commit hook runs the same script", () => {
    const hooks = readFileSync(join(projectRoot, ".pre-commit-config.yaml"), "utf8");
    expect(hooks).toContain("entry: pnpm run typecheck");
  });

  test("no production build includes tests, test helpers or step definitions", () => {
    const projects = ["packages", "packages/modules"].flatMap((parent) =>
      readdirSync(join(projectRoot, parent))
        .map((name) => join(parent, name, "tsconfig.json"))
        .filter((config) => existsSync(join(projectRoot, config))),
    );
    expect(projects.length).toBeGreaterThan(3);
    for (const project of projects) {
      const listed = runBin("tsc", ["-p", project, "--listFilesOnly"]);
      const testSources = listed.output
        .split("\n")
        .filter((file) => file.startsWith(projectRoot) && !file.includes("/node_modules/"))
        .filter((file) => /\/(test|acceptance)\/|\.test\.tsx?$|fixtures?\.tsx?$/.test(file));
      expect(testSources, project).toEqual([]);
    }
  }, 60_000);
});
