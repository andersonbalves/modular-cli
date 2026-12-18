import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createFsWatcher } from "../adapters/outbound/watch/fs-watcher.js";
import { createSpawner } from "../adapters/outbound/watch/spawner.js";
import { createTerminal, type SttyPort } from "../adapters/outbound/watch/terminal.js";
import { runSupervisor } from "../application/watch/watch.flow.js";
import { exitCodeOf, err, toEnvelope } from "@modular-cli/sdk";
import { isCiValue } from "../domain/execution-env.js";
import { renderFailure } from "../domain/render-human.js";
import { parseDevAddonDirectories } from "../domain/watch/dev-directories.js";
import { planWatch } from "../domain/watch/watch-plan.js";
import type { Timers } from "../domain/watch/watch-ports.js";

/** Facts read from the process by `runProcess`; this file reads none itself. */
export interface WatchProcessFacts {
  readonly argv: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  readonly platform: NodeJS.Platform;
  readonly execPath: string;
  readonly execArgv: readonly string[];
  /** The entry script of this process (`process.argv[1]`): the child runs the same one. */
  readonly entry: string;
  readonly stdinIsTty: boolean;
  readonly stderrIsTty: boolean;
  readonly stdin: { readonly setRawMode?: (mode: boolean) => unknown };
  readonly writeStdout: (text: string) => void;
  readonly writeStderr: (text: string) => void;
  readonly onInterrupt: (listener: () => void) => () => void;
}

export interface WatchOptions {
  /** Roots a development entry asks to watch besides the Addon directories (REQ-WATCH-02). */
  readonly extraRoots?: readonly string[];
}

const realTimers: Timers = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout | undefined),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (handle) => clearInterval(handle as NodeJS.Timeout | undefined),
};

const readPackageJson = (directory: string): unknown => {
  try {
    return JSON.parse(fs.readFileSync(`${directory}/package.json`, "utf8")) as unknown;
  } catch {
    return undefined;
  }
};

/** `stty` on the terminal this process shares with its child (stdin inherited). */
const systemStty: SttyPort = {
  capture: () => {
    const result = spawnSync("stty", ["-g"], {
      stdio: ["inherit", "pipe", "ignore"],
      encoding: "utf8",
    });
    const state = result.status === 0 ? result.stdout.trim() : "";
    return state === "" ? undefined : state;
  },
  apply: (state) => {
    spawnSync("stty", [state], { stdio: ["inherit", "ignore", "ignore"] });
  },
};

/** `MODULAR_CLI_WATCH_INTERVAL`: a positive number of milliseconds selects polling (REQ-WATCH-09). */
export const pollIntervalOf = (value: string | undefined): number | undefined => {
  const parsed = Number(value);
  return value !== undefined && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

/** Plans and runs the supervisor; resolves with the process exit code. Loads no engine, react or ink. */
export const runWatchMain = async (
  facts: WatchProcessFacts,
  options: WatchOptions = {},
): Promise<number> => {
  const developmentDirs = parseDevAddonDirectories(facts.env["MODULAR_CLI_DEV_ADDONS"], facts.cwd);
  const packageJsons = Object.fromEntries(
    developmentDirs.map((directory) => [directory, readPackageJson(directory)]),
  );
  const planned = planWatch({
    argv: facts.argv,
    ci: isCiValue(facts.env["CI"]),
    developmentDirs,
    packageJsons,
    extraRoots: options.extraRoots ?? [],
  });
  if (planned.isErr()) {
    const error = planned.error;
    if (facts.argv.includes("--json")) {
      facts.writeStdout(`${JSON.stringify(toEnvelope(err(error), "host"))}\n`);
    } else {
      facts.writeStderr(renderFailure(error));
    }
    return exitCodeOf(error);
  }
  const pollIntervalMs = pollIntervalOf(facts.env["MODULAR_CLI_WATCH_INTERVAL"]);
  return runSupervisor(planned.value, {
    watcher: createFsWatcher({
      fs,
      timers: realTimers,
      ...(pollIntervalMs === undefined ? {} : { pollIntervalMs }),
    }),
    spawner: createSpawner({
      spawn,
      timers: realTimers,
      platform: facts.platform,
      command: facts.execPath,
      prefixArgs: [...facts.execArgv, facts.entry],
      env: facts.env,
      killTree: async (pid) => {
        spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
      },
    }),
    terminal: createTerminal({
      stdinIsTty: facts.stdinIsTty,
      stderrIsTty: facts.stderrIsTty,
      stdin: facts.stdin,
      writeStderr: facts.writeStderr,
      ...(facts.platform === "win32" ? {} : { stty: systemStty }),
    }),
    timers: realTimers,
    writeStderr: facts.writeStderr,
    onInterrupt: facts.onInterrupt,
  });
};
