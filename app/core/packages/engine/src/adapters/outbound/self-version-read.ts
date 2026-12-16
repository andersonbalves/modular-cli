import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import semver from "semver";

export interface SelfVersionInfo {
  readonly nodeVersion: string;
  readonly entry: string;
  readonly previous?: string;
  readonly channel: "latest" | "dev";
}

export async function readSelfVersion(
  home: string,
  version: string,
): Promise<SelfVersionInfo | undefined> {
  if (semver.valid(version) !== version) return undefined;
  try {
    const value: unknown = JSON.parse(
      await readFile(join(home, "versions", version, "version.json"), "utf8"),
    );
    if (
      typeof value !== "object" ||
      value === null ||
      !("nodeVersion" in value) ||
      typeof value.nodeVersion !== "string" ||
      semver.valid(value.nodeVersion) !== value.nodeVersion ||
      !("entry" in value) ||
      typeof value.entry !== "string"
    )
      return undefined;
    const previous =
      "previous" in value &&
      typeof value.previous === "string" &&
      semver.valid(value.previous) === value.previous
        ? value.previous
        : undefined;
    const channel = "channel" in value && value.channel === "dev" ? "dev" : "latest";
    return {
      nodeVersion: value.nodeVersion,
      entry: value.entry,
      channel,
      ...(previous === undefined ? {} : { previous }),
    };
  } catch {
    return undefined;
  }
}

export async function listSelfVersions(home: string): Promise<readonly string[]> {
  const entries = await readdir(join(home, "versions"));
  return entries.filter((name) => semver.valid(name) === name).sort(semver.compare);
}
