import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runNode, stageFile } from "./support.ts";

const NS = "project-refs";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

type Files = Record<string, string>;

const runRefs = (id: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) stageFile(`${NS}/${id}/${path}`, content);
  return runNode([
    "scripts/check-project-refs.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
  ]);
};

const rootManifest = (extra: object = {}): string =>
  JSON.stringify({ name: "scratch-project", private: true, ...extra });

const pkg = (name: string, extra: object = {}): string =>
  JSON.stringify({ name, version: "0.1.0", ...extra });

const withDependency = (name: string, spec: string, field = "dependencies"): Files => ({
  "package.json": rootManifest(),
  "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
  "packages/engine/package.json": pkg("@modular-cli/engine", { [field]: { [name]: spec } }),
  "packages/module-api/package.json": pkg("@modular-cli/module-api"),
});

const lockfile = (importer: string, name: string, version: string): string =>
  [
    "lockfileVersion: '9.0'",
    "importers:",
    `  ${importer}:`,
    "    dependencies:",
    `      '${name}':`,
    `        specifier: ${version}`,
    `        version: ${version}`,
    "",
  ].join("\n");

describe("development workflow: no filesystem references across projects", () => {
  test.each([
    ["link: to another project", "link:../../../api/packages/sdk"],
    ["file: to another project", "file:../../../api/packages/sdk"],
    ["portal: to another project", "portal:../../../api/packages/sdk"],
  ])("REQ-DEV-02 %s fails naming the file and the dependency", (_title, spec) => {
    const result = runRefs(
      `manifest-${spec.slice(0, 4)}`,
      withDependency("@modular-cli/sdk", spec),
    );
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("packages/engine/package.json");
    expect(result.output).toContain("@modular-cli/sdk");
    expect(result.output).toContain(spec);
  });

  test("REQ-DEV-02 workspace: pointing to a package that is not in the project fails", () => {
    const result = runRefs("workspace-unknown", withDependency("@modular-cli/sdk", "workspace:*"));
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("packages/engine/package.json");
    expect(result.output).toContain("@modular-cli/sdk");
  });

  test("REQ-DEV-02 devDependencies and overrides are checked too", () => {
    expect(
      runRefs(
        "dev-dependency",
        withDependency("@modular-cli/sdk", "link:../../../api/packages/sdk", "devDependencies"),
      ).status,
    ).not.toBe(0);
    const overrides = runRefs("overrides", {
      ...withDependency("@modular-cli/module-api", "workspace:*"),
      "package.json": rootManifest({
        pnpm: { overrides: { "@modular-cli/sdk": "link:../api/packages/sdk" } },
      }),
    });
    expect(overrides.status).not.toBe(0);
    expect(overrides.output).toContain("package.json");
    expect(overrides.output).toContain("@modular-cli/sdk");
  });

  test("REQ-DEV-02 overrides in pnpm-workspace.yaml are checked", () => {
    const result = runRefs("workspace-yaml-overrides", {
      ...withDependency("@modular-cli/module-api", "workspace:*"),
      "pnpm-workspace.yaml":
        "packages:\n  - packages/*\noverrides:\n  '@modular-cli/sdk': link:../api/packages/sdk\n",
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-workspace.yaml");
  });

  test("REQ-DEV-02 a lockfile that links outside the project fails", () => {
    const result = runRefs("lockfile-outside", {
      ...withDependency("@modular-cli/module-api", "workspace:*"),
      "pnpm-lock.yaml": lockfile(
        "packages/engine",
        "@modular-cli/sdk",
        "link:../../../api/packages/sdk",
      ),
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-lock.yaml");
    expect(result.output).toContain("@modular-cli/sdk");
  });

  test("REQ-DEV-02 every document of a multi-document lockfile is checked", () => {
    const outside = lockfile(
      "packages/engine",
      "@modular-cli/sdk",
      "link:../../../api/packages/sdk",
    );
    const inside = lockfile("packages/engine", "@modular-cli/module-api", "link:../module-api");
    const files = withDependency("@modular-cli/module-api", "workspace:*");
    expect(
      runRefs("lockfile-docs-ok", { ...files, "pnpm-lock.yaml": `---\n${inside}\n---\n${inside}` })
        .status,
    ).toBe(0);
    const result = runRefs("lockfile-docs-bad", {
      ...files,
      "pnpm-lock.yaml": `---\n${inside}\n---\n${outside}`,
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-lock.yaml");
  });

  test("REQ-DEV-05 a -dev. prerelease version in a source manifest fails", () => {
    const result = runRefs("dev-version", {
      "package.json": rootManifest(),
      "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
      "packages/sdk/package.json": pkg("@modular-cli/sdk", {
        version: "0.1.0-dev.20261211T101500Z",
      }),
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("packages/sdk/package.json");
    expect(result.output).toContain("0.1.0-dev.20261211T101500Z");
  });

  test("REQ-DEV-02 workspace: between packages of the same project is not reported", () => {
    const result = runRefs("workspace-internal", {
      ...withDependency("@modular-cli/module-api", "workspace:*"),
      "pnpm-lock.yaml": lockfile(
        "packages/engine",
        "@modular-cli/module-api",
        "link:../module-api",
      ),
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });

  test("REQ-DEV-02 registry versions and the dev dist-tag are not reported", () => {
    const result = runRefs("registry-ranges", {
      ...withDependency("@modular-cli/sdk", "dev"),
      "pnpm-lock.yaml": lockfile(
        "packages/engine",
        "@modular-cli/sdk",
        "0.1.0-dev.20261211T101500Z",
      ),
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });
});
