/** Runs one acceptance executor as a child process and measures it from the outside. */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import type { Conditions, Run } from "../domain/comparison.ts";
import type { SuiteReport } from "../domain/suite-report.ts";
import { reportFromMessages } from "./cucumber-messages.ts";

export const CORE = fileURLToPath(new URL("../../", import.meta.url));
const ACCEPTANCE = join(CORE, "acceptance");
const RUNNER_MANIFEST = join(CORE, "acceptance-rs", "Cargo.toml");
const RUNNER = join(CORE, "acceptance-rs", "target", "release", "modular-cli-acceptance-runner");
const CUCUMBER = join(ACCEPTANCE, "node_modules", ".bin", "cucumber-js");
const RSS_POLL_MS = 100;
const SERVICES = [
  "http://localhost:48873/-/ping",
  "http://localhost:48085/default/.well-known/openid-configuration",
  "http://localhost:48086/_requests",
  "http://localhost:44318/",
];

export interface Selection {
  readonly workers: number;
  readonly tags?: string;
  /** Relative to `acceptance/`; every feature when empty. */
  readonly paths: readonly string[];
}

export const buildRunner = (): void => {
  execFileSync("cargo", ["build", "--release", "--manifest-path", RUNNER_MANIFEST], {
    stdio: "inherit",
  });
};

/** Resident memory of a process and its descendants, where `/proc` exists. */
const treeRss = (root: number): number => {
  const processes = readdirSync("/proc").flatMap((entry) => {
    if (!/^\d+$/.test(entry)) return [];
    try {
      const status = readFileSync(`/proc/${entry}/status`, "utf8");
      const field = (name: string): number =>
        Number(new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(status)?.[1] ?? 0);
      return [{ pid: Number(entry), parent: field("PPid"), rss: field("VmRSS") * 1024 }];
    } catch {
      return []; // It exited while we were looking.
    }
  });
  const children = Map.groupBy(processes, ({ parent }) => parent);
  const sum = (pid: number): number =>
    (children.get(pid) ?? []).reduce((total, child) => total + child.rss + sum(child.pid), 0);
  return (processes.find(({ pid }) => pid === root)?.rss ?? 0) + sum(root);
};

const hashOf = (roots: readonly string[]): string => {
  const hash = createHash("sha256");
  const walk = (path: string): void => {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) hash.update(child).update(readFileSync(child));
    }
  };
  for (const root of roots) walk(root);
  return hash.digest("hex").slice(0, 16);
};

const distDirectories = (): string[] =>
  ["packages", "packages/modules"].flatMap((parent) =>
    readdirSync(join(CORE, parent))
      .map((name) => join(CORE, parent, name, "dist"))
      .filter((dist) => existsSync(dist)),
  );

export const readConditions = async (): Promise<Conditions> => {
  const answered = await Promise.all(
    SERVICES.map((url) =>
      fetch(url, { signal: AbortSignal.timeout(3000) }).then(
        () => true,
        () => false,
      ),
    ),
  );
  return {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { cwd: CORE, encoding: "utf8" }).trim(),
    binary: hashOf(distDirectories()),
    fixtures: hashOf([join(ACCEPTANCE, "fixtures"), join(ACCEPTANCE, "features")]),
    services: answered.every(Boolean) ? "up" : "down",
  };
};

const commandOf = (
  runner: SuiteReport["runner"],
  { workers, tags, paths }: Selection,
  output: string,
): readonly [string, readonly string[]] => {
  const filter = tags === undefined ? [] : ["--tags", tags];
  if (runner === "rust")
    return [RUNNER, ["--workers", String(workers), ...filter, "--report", output, ...paths]];
  return [
    CUCUMBER,
    [
      // The default configuration adds every feature to the paths given on the command line.
      ...(paths.length === 0 ? [] : ["--config", "cucumber.fixtures.mjs", ...paths]),
      ...(workers === 1 ? [] : ["--parallel", String(workers)]),
      ...filter,
      "--format",
      `message:${output}`,
    ],
  ];
};

/**
 * A runner that dies without a report yields an empty, failed one: an incomplete pair. With a
 * service down it is not started at all, and the pair is invalid before spending a run on it.
 */
export const execute = async (
  runner: SuiteReport["runner"],
  selection: Selection,
  conditionsOf: () => Promise<Conditions> = readConditions,
): Promise<Run> => {
  const conditions = await conditionsOf();
  const failed: SuiteReport = {
    runner,
    workers: selection.workers,
    success: false,
    totalMs: 0,
    phases: [],
    cases: [],
  };
  if (conditions.services !== "up") return { wallMs: 0, conditions, report: failed };
  const directory = await mkdtemp(join(tmpdir(), "modular-cli-suite-"));
  const output = join(directory, "output");
  const [command, args] = commandOf(runner, selection, output);
  try {
    const started = performance.now();
    const child = spawn(command, [...args], { cwd: ACCEPTANCE, stdio: "ignore" });
    let peak = 0;
    const sampler = existsSync("/proc/self/status")
      ? setInterval(() => (peak = Math.max(peak, treeRss(child.pid!))), RSS_POLL_MS)
      : undefined;
    const code = await new Promise<number | null>((done) => {
      child.on("error", () => done(null));
      child.on("close", done);
    });
    clearInterval(sampler);
    const wallMs = performance.now() - started;
    let report: SuiteReport = { ...failed, totalMs: wallMs };
    if (existsSync(output)) {
      const text = readFileSync(output, "utf8");
      report =
        runner === "rust"
          ? (JSON.parse(text) as SuiteReport)
          : reportFromMessages(text, selection.workers);
    }
    return {
      wallMs,
      ...(peak === 0 ? {} : { peakRssBytes: peak }),
      conditions,
      report: { ...report, success: report.success && code === 0 },
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};
