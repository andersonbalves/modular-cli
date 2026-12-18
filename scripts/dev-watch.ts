/**
 * `task dev:watch` (REQ-DEV-13, ADR 0017): rebuild on change and rerun a command under the watch
 * supervisor, from the CLI source.
 *
 *   node scripts/dev-watch.ts [--root <repo>] [--home <cli home>] <command...>
 *
 * Starts, in parallel: the `watch` script (`tsc --watch`) of the packages of `app/core` and `app/addons-examples`,
 * the same for the three `app/api` packages only while a development link is active, and the
 * supervised development CLI (`bin-dev.mjs --watch <command...>`) with the development home. Ends
 * everything it started when it ends, or when any part dies. Tooling script, not product code.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { readState } from "./dev-link.ts";

export interface Job {
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string>>;
  /** The supervised CLI: when it ends, the whole task ends. */
  readonly primary?: boolean;
  /**
   * Runs in its own process group, so the terminal's Ctrl+C does not reach it (only the supervisor
   * decides what Ctrl+C means) and the whole tree can be stopped at once.
   */
  readonly detached?: boolean;
}

const watcher = (root: string, project: string): Job => ({
  name: project,
  command: "pnpm",
  args: ["--dir", join(root, project), "run", "watch"],
  cwd: root,
  detached: true,
});

/** Pure: what to start, and the lines to print before. */
export const planJobs = (options: {
  readonly root: string;
  readonly home: string;
  readonly linked: boolean;
  readonly cliArgs: readonly string[];
}): { readonly jobs: Job[]; readonly notes: string[] } => {
  const { root, home, linked, cliArgs } = options;
  const jobs: Job[] = [
    watcher(root, "app/core"),
    watcher(root, "app/addons-examples"),
    ...(linked ? [watcher(root, "app/api")] : []),
    {
      name: "cli",
      command: process.execPath,
      args: [join(root, "app/core/packages/cli/dev/bin-dev.mjs"), "--watch", ...cliArgs],
      cwd: root,
      env: {
        MODULAR_CLI_HOME: home,
        NPM_CONFIG_USERCONFIG: join(root, ".user", ".npmrc"),
      },
      primary: true,
    },
  ];
  const notes = linked
    ? ["Development link active: app/api is rebuilt and watched too."]
    : [
        "app/api is not watched: changes there need `task dev:link` (then restart this task) or `task dev:sync-api`.",
      ];
  return { jobs, notes };
};

type Spawn = (
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; stdio: "inherit"; detached: boolean },
) => ChildProcess;

/** Signals the job: its whole process group when detached (pnpm starts tsc below it), else the child. */
const signalJob = (child: ChildProcess, detached: boolean, signal: NodeJS.Signals): void => {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (detached && child.pid !== undefined && process.platform !== "win32") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // The group is already gone: fall through to the child itself.
    }
  }
  child.kill(signal);
};

/**
 * Runs the jobs until the primary one ends, any job fails, or `signal` aborts; then stops all of
 * them (SIGTERM, then SIGKILL after `killAfterMs`) and resolves with the exit code.
 */
export const runJobs = async (
  jobs: readonly Job[],
  deps: { readonly spawn: Spawn; readonly signal: AbortSignal; readonly killAfterMs?: number; readonly log?: (line: string) => void },
): Promise<number> => {
  const log = deps.log ?? ((line: string) => console.error(line));
  const children = new Map<string, ChildProcess>();
  const closed = new Map<string, Promise<void>>();
  let code: number | undefined;
  const { promise: finished, resolve: finish } = Promise.withResolvers<void>();

  const end = (exit: number): void => {
    if (code === undefined) code = exit;
    finish();
  };
  for (const job of jobs) {
    const child = deps.spawn(job.command, job.args, {
      cwd: job.cwd,
      env: { ...process.env, ...job.env },
      stdio: "inherit",
      detached: job.detached === true,
    });
    children.set(job.name, child);
    closed.set(
      job.name,
      new Promise<void>((resolveClosed) => {
        child.once("error", () => {
          log(`${job.name}: could not be started`);
          end(1);
          resolveClosed();
        });
        child.once("exit", (exitCode) => {
          if (job.primary === true) end(exitCode ?? 1);
          else if (code === undefined) {
            log(`${job.name} stopped unexpectedly (code ${exitCode ?? "none"}); ending.`);
            end(1);
          }
          resolveClosed();
        });
      }),
    );
  }
  if (deps.signal.aborted) end(0);
  else deps.signal.addEventListener("abort", () => end(0), { once: true });

  await finished;
  const killAfter = deps.killAfterMs ?? 2000;
  const detachedByName = new Map(jobs.map((job) => [job.name, job.detached === true]));
  const signalAll = (signal: NodeJS.Signals): void => {
    for (const [name, child] of children) signalJob(child, detachedByName.get(name) === true, signal);
  };
  const forced = setTimeout(() => signalAll("SIGKILL"), killAfter);
  signalAll("SIGTERM");
  await Promise.all(closed.values());
  clearTimeout(forced);
  return code ?? 0;
};

const main = async (): Promise<number> => {
  const args = process.argv.slice(2);
  const take = (flag: string): string | undefined => {
    const index = args.indexOf(flag);
    if (index < 0) return undefined;
    return args.splice(index, 2)[1];
  };
  const root = resolve(take("--root") ?? ".");
  const home = take("--home") ?? join(root, ".user", ".modular-cli");
  const linked = Object.keys(readState(root)?.projects ?? {}).length > 0;
  const { jobs, notes } = planJobs({ root, home, linked, cliArgs: args });
  for (const note of notes) console.error(note);
  if (!existsSync(join(root, "app/core/packages/cli/dev/bin-dev.mjs"))) {
    console.error("dev:watch: run it from the repository root.");
    return 2;
  }
  // The development home and a first build, as `task cli` does, so the supervised CLI has a dist.
  for (const [command, commandArgs] of [
    ["node", [join(root, "scripts/prepare-dev-home.mjs"), home]],
    ["pnpm", ["--dir", join(root, "app/core"), "run", "build"]],
  ] as const) {
    const step = await runJobs([{ name: command, command, args: commandArgs, cwd: root, primary: true }], {
      spawn: spawn as Spawn,
      signal: new AbortController().signal,
    });
    if (step !== 0) return step;
  }
  const controller = new AbortController();
  // Ctrl+C reaches the supervised CLI (same foreground group), which decides what it means: cancel
  // the run, leave the watch, or leave at once. This task ends when the CLI does.
  process.on("SIGINT", () => undefined);
  process.on("SIGTERM", () => controller.abort());
  return runJobs(jobs, { spawn: spawn as Spawn, signal: controller.signal });
};

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  process.exitCode = await main();
}
