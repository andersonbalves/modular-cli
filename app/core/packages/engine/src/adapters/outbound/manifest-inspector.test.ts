import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createManifestInspector } from "./manifest-inspector.js";

const directories: string[] = [];
const makeTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), "addon-inspect-"));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const writeStagedPackage = async (
  generationDir: string,
  packageName: string,
  entrySource: string,
): Promise<string> => {
  const pkgDir = join(generationDir, "node_modules", ...packageName.split("/"));
  await mkdir(pkgDir, { recursive: true });
  await writeFile(
    join(pkgDir, "package.json"),
    JSON.stringify({ name: packageName, version: "1.0.0", type: "module", main: "./index.js" }),
  );
  await writeFile(join(pkgDir, "index.js"), entrySource, "utf8");
  return pkgDir;
};

describe("REQ-INST-05 manifest-inspector", () => {
  test("imports and validates a manifest inside a child process so import-time side effects run only in the child", async () => {
    const dir = await makeTempDir();
    const markerFile = join(dir, "side-effect.txt");
    const pkgDir = await writeStagedPackage(
      dir,
      "@acme/side-effect",
      [
        `import { writeFileSync } from "node:fs";`,
        `writeFileSync(${JSON.stringify(markerFile)}, String(process.pid));`,
        `export default {`,
        `  id: "side-effect",`,
        `  name: "Side Effect",`,
        `  version: "1.0.0",`,
        `  apiVersion: 1,`,
        `  description: "Fixture with import side effect",`,
        `  commandPrefix: "fx",`,
        `  commands: [{ path: ["fx", "ping"], summary: "Ping", loadHeadless: async () => ({ execute: async () => ({ kind: "ok" }) }) }],`,
        `  permissions: { env: ["FX_TOKEN"] },`,
        `  configFields: [{ key: "apiKey", description: "Key", type: "string", secret: true }],`,
        `};`,
      ].join("\n"),
    );

    const inspector = createManifestInspector();
    const result = await inspector.inspect({
      generationDir: dir,
      packageDir: pkgDir,
      packageName: "@acme/side-effect",
    });

    if (result.isErr()) throw new Error(JSON.stringify(result.error));
    const data = result.value;
    expect(data.id).toBe("side-effect");
    expect(data.commandPrefix).toBe("fx");
    expect(data.permissions.env).toEqual(["FX_TOKEN"]);
    expect(data.configFields[0]?.secret).toBe(true);

    const childPid = Number(await readFile(markerFile, "utf8"));
    expect(childPid).toBeGreaterThan(0);
    expect(childPid).not.toBe(process.pid);
  });

  test("aborts with the SDK validation code when the manifest is invalid", async () => {
    const dir = await makeTempDir();
    const pkgDir = await writeStagedPackage(
      dir,
      "@acme/bad-manifest",
      `export default { id: "INVALID ID WITH SPACES", apiVersion: 999, description: "", commands: [] };`,
    );

    const inspector = createManifestInspector();
    const result = await inspector.inspect({
      generationDir: dir,
      packageDir: pkgDir,
      packageName: "@acme/bad-manifest",
    });

    const error = result._unsafeUnwrapErr();
    expect(["UNSUPPORTED_API_VERSION", "INVALID_MANIFEST"]).toContain(error.code);
    expect(error.category).toBe("VALIDATION");
  });

  test("returns INSPECTION_TIMEOUT when the manifest hangs at import time", async () => {
    const dir = await makeTempDir();
    const pkgDir = await writeStagedPackage(
      dir,
      "@acme/hanging",
      `console.error("still loading..."); await new Promise((resolve) => setTimeout(resolve, 10000)); export default {};`,
    );

    const inspector = createManifestInspector({ timeoutMs: 250 });
    const result = await inspector.inspect({
      generationDir: dir,
      packageDir: pkgDir,
      packageName: "@acme/hanging",
    });

    const error = result._unsafeUnwrapErr();
    expect(error.code).toBe("INSPECTION_TIMEOUT");
    expect(error.category).toBe("INTERNAL");
    expect(error.message).toContain("@acme/hanging");
    expect(error.hint).toContain("still loading...");
  });
});
