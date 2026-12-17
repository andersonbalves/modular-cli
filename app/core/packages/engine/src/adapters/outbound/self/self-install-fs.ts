import { access, cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import semver from "semver";
import { writeFileAtomic } from "../filesystem/atomic-write.js";

export interface PreparedSelfVersion {
  readonly node: string;
  readonly temporaryEntry: string;
  readonly finalEntry: string;
  readonly nodeVersion: string;
}

export async function prepareSelfVersion(
  home: string,
  stage: { readonly tempDir: string; readonly finalDir: string },
  previous: string,
  platform: string,
  arch: string,
  channel: "latest" | "dev",
): Promise<PreparedSelfVersion> {
  const cli = join(stage.tempDir, "node_modules", "@modular-cli", "cli");
  const metadata = JSON.parse(await readFile(join(cli, "package.json"), "utf8")) as {
    modularCli?: { nodeVersion?: unknown };
  };
  const nodeVersion = metadata.modularCli?.nodeVersion;
  if (typeof nodeVersion !== "string" || semver.valid(nodeVersion) !== nodeVersion)
    throw new Error("invalid runtime version");
  const packageName = `runtime-${platform}-${arch}`;
  let source = join(stage.tempDir, "node_modules", "@modular-cli", packageName);
  try {
    await access(source);
  } catch {
    source = join(cli, "node_modules", "@modular-cli", packageName);
  }
  const runtimeMetadata = JSON.parse(await readFile(join(source, "runtime.json"), "utf8")) as {
    nodeVersion?: unknown;
  };
  if (runtimeMetadata.nodeVersion !== nodeVersion) throw new Error("runtime version mismatch");
  const runtimeRoot = join(home, "runtime");
  const runtime = join(runtimeRoot, nodeVersion);
  await mkdir(runtimeRoot, { recursive: true });
  try {
    await access(runtime);
  } catch {
    const tempRuntime = `${runtime}.tmp`;
    await rm(tempRuntime, { recursive: true, force: true });
    await cp(source, tempRuntime, { recursive: true, dereference: true });
    await rename(tempRuntime, runtime);
  }
  const finalEntry = join(stage.finalDir, "node_modules", "@modular-cli", "cli", "dist", "bin.js");
  const temporaryEntry = join(cli, "dist", "bin.js");
  const node = platform === "win32" ? join(runtime, "node.exe") : join(runtime, "bin", "node");
  await writeFile(
    join(stage.tempDir, "version.json"),
    JSON.stringify({ nodeVersion, entry: finalEntry, previous, channel }) + "\n",
  );
  await writeFile(
    join(stage.tempDir, "version.cmd"),
    `@set "NODE_VER=${nodeVersion}"\r\n@set "ENTRY=${finalEntry.replaceAll("%", "%%")}"\r\n`,
  );
  return { node, temporaryEntry, finalEntry, nodeVersion };
}

export async function existingSelfVersion(
  stage: { readonly finalDir: string },
  nodeVersion: string,
): Promise<{ readonly entry: string; readonly metadata: Record<string, unknown> } | undefined> {
  try {
    await access(stage.finalDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  const metadata = JSON.parse(
    await readFile(join(stage.finalDir, "version.json"), "utf8"),
  ) as Record<string, unknown>;
  const entry = join(stage.finalDir, "node_modules", "@modular-cli", "cli", "dist", "bin.js");
  if (metadata["nodeVersion"] !== nodeVersion || metadata["entry"] !== entry)
    throw new Error("existing version metadata is invalid");
  return { entry, metadata };
}

export async function recordPreviousVersion(
  stage: { readonly finalDir: string },
  metadata: Record<string, unknown>,
  previous: string,
  channel: "latest" | "dev",
): Promise<void> {
  await writeFileAtomic(
    join(stage.finalDir, "version.json"),
    JSON.stringify({ ...metadata, previous, channel }) + "\n",
  );
}
