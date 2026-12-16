/**
 * Startup matrix (REQ-PERF-01): `node bench/startup.ts [--samples 20] [--addons 0,20,100,500] [--out file]`.
 * Timed samples run the built binary uninstrumented; imports and fs calls come from one extra
 * instrumented run per condition. Every home is temporary.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { writeAddonHome } from "./adapters/addon-home.ts";
import { readEnvironment } from "./adapters/environment.ts";
import { applyCacheState, CACHE_STATES, type CacheState } from "./domain/cache-state.ts";
import { lazyViolations, type Probe } from "./domain/probe.ts";
import { summarize, type Sample } from "./domain/summarize.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const BIN = join(here, "..", "packages", "cli", "dist", "bin.js");
const PRELOAD = join(here, "adapters", "probe-preload.mjs");
const TIME = "/usr/bin/time";

/** Built-in commands, so every home size runs the same work beyond discovery. */
const COMMANDS = {
  version: { args: ["--version"], marker: undefined },
  help: { args: ["--help"], marker: undefined },
  json: { args: ["config", "show", "--json"], marker: undefined },
  tui: { args: ["config", "show", "--simulate-tui"], marker: "Configuração da CLI" },
} as const;
type Command = keyof typeof COMMANDS;

const { values } = parseArgs({
  options: {
    samples: { type: "string", default: "20" },
    addons: { type: "string", default: "0,20,100,500" },
    out: { type: "string", default: join(here, "results", "startup.json") },
  },
});

interface Measured {
  readonly durationMs: number;
  readonly rssBytes?: number;
  readonly failed: boolean;
}

/** For the TUI the duration ends at the first render; otherwise at exit. */
const launch = async (
  home: string,
  command: Command,
  nodeArgs: readonly string[],
  env: Readonly<Record<string, string>>,
): Promise<Measured> => {
  const { args, marker } = COMMANDS[command];
  const rssFile = join(home, "rss.txt");
  const timed = existsSync(TIME);
  const argv = [...nodeArgs, BIN, ...args];
  await rm(rssFile, { force: true });
  const started = performance.now();
  const child = spawn(
    timed ? TIME : process.execPath,
    timed ? ["-f", "%M", "-o", rssFile, process.execPath, ...argv] : argv,
    {
      env: { PATH: process.env["PATH"] ?? "", HOME: home, MODULAR_CLI_HOME: home, ...env },
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 60_000,
    },
  );
  let stdout = "";
  let rendered: number | undefined;
  child.stdout?.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
    if (marker !== undefined && stdout.includes(marker)) rendered ??= performance.now();
  });
  const code = await new Promise<number | null>((done) => {
    child.on("error", () => done(null));
    child.on("close", done);
  });
  const ended = performance.now();
  const kib = Number((await readFile(rssFile, "utf8").catch(() => "")).trim().split("\n").at(-1));
  return {
    durationMs: (rendered ?? ended) - started,
    ...(kib > 0 ? { rssBytes: kib * 1024 } : {}),
    failed: code !== 0 || (marker !== undefined && rendered === undefined),
  };
};

const cacheFile = (home: string): string => join(home, "addons", "manifest-cache.json");

const setCache = async (home: string, state: CacheState, warm: string): Promise<void> => {
  const content = applyCacheState(state, warm);
  if (content === undefined) await rm(cacheFile(home), { force: true });
  else await writeFile(cacheFile(home), content);
};

const probeOf = async (
  home: string,
  command: Command,
): Promise<Omit<Probe, "command" | "addons" | "cache">> => {
  const report = join(home, "probe.json");
  await rm(report, { force: true });
  await launch(home, command, ["--import", PRELOAD], { BENCH_PROBE_TO: report });
  const { urls, fsCalls } = JSON.parse(await readFile(report, "utf8")) as {
    urls: string[];
    fsCalls: number;
  };
  return {
    modules: urls.length,
    addonPackages: new Set(urls.flatMap((url) => /@bench\/(bench-\d+)/.exec(url)?.[1] ?? [])).size,
    uiModules: urls.filter((url) =>
      /\/node_modules\/(react|ink)\/|tui-components|\/dist\/tui\//.test(url),
    ).length,
    fsCalls,
  };
};

const sizes = values.addons.split(",").map(Number);
const rounds = Number(values.samples);
const environment = readEnvironment();
const root = await mkdtemp(join(tmpdir(), "modular-cli-bench-"));
try {
  const homes: { addons: number; home: string; warm: string }[] = [];
  for (const addons of sizes) {
    const home = join(root, String(addons));
    await mkdir(home);
    await writeAddonHome(home, addons);
    await launch(home, "version", [], {});
    homes.push({ addons, home, warm: await readFile(cacheFile(home), "utf8") });
  }
  const conditions = homes.flatMap((entry) =>
    (Object.keys(COMMANDS) as Command[]).flatMap((command) =>
      CACHE_STATES.filter((cache) => cache !== "stale" || entry.addons > 0).map((cache) => ({
        ...entry,
        command,
        cache,
      })),
    ),
  );
  const probes: Probe[] = [];
  for (const { command, addons, cache, home, warm } of conditions) {
    await setCache(home, cache, warm);
    probes.push({ command, addons, cache, ...(await probeOf(home, command)) });
  }
  const samples: Sample[] = [];
  // Round robin, so drift of the machine spreads over every condition instead of biasing one.
  for (let round = 1; round <= rounds; round += 1) {
    for (const { command, addons, cache, home, warm } of conditions) {
      await setCache(home, cache, warm);
      samples.push({ command, addons, cache, ...(await launch(home, command, [], {})) });
    }
    process.stdout.write(`round ${round}/${rounds}\n`);
  }
  const rows = summarize(samples);
  const violations = lazyViolations(probes);
  const out = resolve(values.out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(
    out,
    `${JSON.stringify({
      environment,
      unsupported: existsSync(TIME) ? [] : ["rss"],
      probes,
      violations,
      rows,
      samples,
    })}\n`,
  );
  process.stdout.write(`${out}: ${samples.length} samples, ${violations.length} violations\n`);
  if (violations.length > 0 || samples.some((sample) => sample.failed)) process.exitCode = 1;
} finally {
  await rm(root, { recursive: true, force: true });
}
