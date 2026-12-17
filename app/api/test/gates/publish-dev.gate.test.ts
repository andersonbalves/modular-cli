import { execFile } from "node:child_process";
import { cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, stageFile } from "./support.ts";

const NS = "publish-dev";
const run = promisify(execFile);
const registry = "http://localhost:48873";
const unique = `gate${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const names = [`@modular-cli/${unique}-a`, `@modular-cli/${unique}-b`];

beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

const scratch = (id: string): string => join(projectRoot, "test/gates/.scratch", NS, id);

const stageWorkspace = (id: string): void => {
  stageFile(`${NS}/${id}/package.json`, JSON.stringify({ name: `root-${id}`, private: true }));
  stageFile(`${NS}/${id}/pnpm-workspace.yaml`, "packages:\n  - packages/*\n");
  cpSync(join(projectRoot, ".npmrc"), join(scratch(id), ".npmrc"));
  stageFile(
    `${NS}/${id}/packages/a/package.json`,
    JSON.stringify({ name: names[0], version: "0.1.0" }),
  );
  stageFile(
    `${NS}/${id}/packages/b/package.json`,
    JSON.stringify({
      name: names[1],
      version: "0.1.0",
      dependencies: { [names[0]!]: "workspace:^" },
    }),
  );
};

const publish = async (id: string, env: Record<string, string> = {}) => {
  try {
    const { stdout, stderr } = await run(
      process.execPath,
      ["scripts/publish-dev.ts", "--root", scratch(id)],
      {
        cwd: projectRoot,
        env: { ...process.env, MODULAR_CLI_PUBLISH_CHECK: "node -e 0", ...env },
      },
    );
    return { status: 0, output: `${stdout}${stderr}` };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { status: failure.code ?? 1, output: `${failure.stdout ?? ""}${failure.stderr ?? ""}` };
  }
};

const distTags = async (name: string): Promise<Record<string, string>> => {
  const response = await fetch(`${registry}/${name.replace("/", "%2f")}`);
  return response.ok
    ? ((await response.json()) as { "dist-tags": Record<string, string> })["dist-tags"]
    : {};
};

const manifestOf = (id: string, pkg: string): string =>
  readFileSync(join(scratch(id), `packages/${pkg}/package.json`), "utf8");

describe("development workflow: development prerelease publishing", () => {
  test("REQ-DEV-05 two runs publish distinct prereleases, tag dev on the latest, and leave manifests unchanged", async () => {
    stageWorkspace("twice");
    const before = [manifestOf("twice", "a"), manifestOf("twice", "b")];
    const first = await publish("twice");
    const firstTag = (await distTags(names[0]!))["dev"];
    const second = await publish("twice");
    const secondTag = (await distTags(names[0]!))["dev"];

    expect(first.status, first.output).toBe(0);
    expect(second.status, second.output).toBe(0);
    expect(firstTag).toMatch(/^0\.1\.0-dev\./);
    expect(secondTag).toMatch(/^0\.1\.0-dev\./);
    expect(secondTag).not.toBe(firstTag);
    expect((await distTags(names[1]!))["dev"]).toBe(secondTag);
    expect([manifestOf("twice", "a"), manifestOf("twice", "b")]).toEqual(before);
    expect(second.output).toContain(`${names[0]}@${secondTag}`);
  }, 60_000);

  test("REQ-DEV-05 the workspace range between packages is rewritten to the published prerelease", async () => {
    stageWorkspace("range");
    await publish("range");
    const tag = (await distTags(names[1]!))["dev"];
    const metadata = (await (
      await fetch(`${registry}/${names[1]!.replace("/", "%2f")}`)
    ).json()) as {
      versions: Record<string, { dependencies: Record<string, string> }>;
    };
    expect(metadata.versions[tag!]?.dependencies[names[0]!]).toBe(`^${tag}`);
  }, 60_000);

  test("REQ-DEV-05 a failing check publishes nothing and keeps the dev tag", async () => {
    stageWorkspace("failing");
    const before = await distTags(names[0]!);
    const result = await publish("failing", {
      MODULAR_CLI_PUBLISH_CHECK: "node -e process.exit(1)",
    });
    expect(result.status).not.toBe(0);
    expect(await distTags(names[0]!)).toEqual(before);
  }, 60_000);

  test("REQ-DEV-05 a failed publish restores the manifests", async () => {
    stageWorkspace("publish-fails");
    stageFile(
      `${NS}/publish-fails/packages/b/package.json`,
      JSON.stringify({ name: "@modular-cli/Invalid Name", version: "0.1.0" }),
    );
    const before = [manifestOf("publish-fails", "a"), manifestOf("publish-fails", "b")];
    const result = await publish("publish-fails", {
      MODULAR_CLI_PUBLISH_CHECK: "node -e 0",
      npm_config_registry: "http://127.0.0.1:9",
    });
    expect(result.status).not.toBe(0);
    expect([manifestOf("publish-fails", "a"), manifestOf("publish-fails", "b")]).toEqual(before);
  }, 60_000);

  test("REQ-DEV-04 with the registry stopped it fails naming task registry:up and publishes nothing", async () => {
    stageWorkspace("down");
    const result = await publish("down", { MODULAR_CLI_REGISTRY: "http://127.0.0.1:9" });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("task registry:up");
  }, 60_000);
});
