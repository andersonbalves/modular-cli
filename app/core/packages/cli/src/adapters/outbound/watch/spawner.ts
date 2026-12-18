import type { ChildProcess, SpawnOptions } from "node:child_process";
import type { ChildHandle, SpawnerPort, Timers } from "../../../domain/watch/watch-ports.js";

/** Graceful termination, then forced after this long (REQ-WATCH-03). */
export const FORCE_AFTER_MS = 2000;

/** Exit code reported for a child that ended by a signal. */
const EXIT_BY_SIGNAL = 1;

export interface SpawnerDeps {
  readonly spawn: (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess;
  readonly timers: Timers;
  readonly platform: NodeJS.Platform;
  /** Node binary and the arguments before the CLI arguments: execArgv and the entry script. */
  readonly command: string;
  readonly prefixArgs: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  /** Windows only: ends a process tree (`taskkill /T /F`). */
  readonly killTree: (pid: number) => Promise<void>;
}

/**
 * Starts the same entry with the same arguments, never through a shell, with the terminal passed
 * through. `stop` sends SIGTERM and then SIGKILL after two seconds; on Windows it ends the tree.
 */
export const createSpawner = (deps: SpawnerDeps): SpawnerPort => ({
  spawn: (argv): ChildHandle => {
    const child = deps.spawn(deps.command, [...deps.prefixArgs, ...argv], {
      stdio: "inherit",
      env: { ...deps.env, MODULAR_CLI_WATCH_CHILD: "1" },
      shell: false,
    });
    let done = false;
    const exited = new Promise<number>((resolve) => {
      child.once("error", () => {
        done = true;
        resolve(EXIT_BY_SIGNAL);
      });
      child.once("exit", (code) => {
        done = true;
        resolve(code ?? EXIT_BY_SIGNAL);
      });
    });
    const stop = async (): Promise<void> => {
      if (done) return;
      if (deps.platform === "win32" && child.pid !== undefined) {
        await deps.killTree(child.pid);
        await exited;
        return;
      }
      child.kill("SIGTERM");
      const forced = deps.timers.setTimeout(() => {
        if (!done) child.kill("SIGKILL");
      }, FORCE_AFTER_MS);
      await exited;
      deps.timers.clearTimeout(forced);
    };
    return { exited, stop };
  },
});
