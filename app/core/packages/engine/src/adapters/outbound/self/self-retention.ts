import { readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import semver from "semver";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../filesystem/lock-file.js";
import { readCurrentVersion } from "./versions-fs.js";

/** Caller holds the self-update lock; leased or unreadable versions are retained. */
export async function collectSelfVersions(
  home: string,
  active: string,
  previous: string | undefined,
  metadata: LockMetadata,
  filesystemSafe?: FilesystemSafetyCheck,
): Promise<void> {
  const versions = join(home, "versions");
  const pointer = join(versions, "current");
  const names = await readdir(versions);
  for (const version of names) {
    if (semver.valid(version) !== version || version === active || version === previous) continue;
    const options = filesystemSafe === undefined ? {} : { filesystemSafe };
    const lease = await takeLock(
      join(home, "locks", `version-${version}.lease`),
      metadata,
      options,
    );
    if (lease.isErr()) continue;
    try {
      if ((await readCurrentVersion(pointer)) !== active) return;
      await rm(join(versions, version), { recursive: true, force: true });
    } finally {
      await lease.value.release();
    }
  }
  const kept = (await readdir(versions)).filter((version) => semver.valid(version) === version);
  const referenced = new Set<string>();
  for (const version of kept) {
    try {
      const json = JSON.parse(await readFile(join(versions, version, "version.json"), "utf8")) as {
        nodeVersion?: unknown;
      };
      if (
        typeof json.nodeVersion !== "string" ||
        semver.valid(json.nodeVersion) !== json.nodeVersion
      )
        return;
      referenced.add(json.nodeVersion);
    } catch {
      return;
    }
  }
  const runtimeDir = join(home, "runtime");
  let runtimes: string[];
  try {
    runtimes = await readdir(runtimeDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  for (const nodeVersion of runtimes) {
    if (semver.valid(nodeVersion) === nodeVersion && !referenced.has(nodeVersion))
      await rm(join(runtimeDir, nodeVersion), { recursive: true, force: true });
  }
}
