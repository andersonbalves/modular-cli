import {
  dueAt,
  initialDebounce,
  onChange,
  poll,
  type DebounceState,
} from "../../domain/watch/debounce.js";
import { exitSummaryLine, restartLine, startLine } from "../../domain/watch/watch-lines.js";
import type { WatchPlan } from "../../domain/watch/watch-plan.js";
import type {
  ChildHandle,
  SpawnerPort,
  TerminalPort,
  Timers,
  WatcherPort,
} from "../../domain/watch/watch-ports.js";
import {
  initialWatchState,
  transition,
  type WatchEffect,
  type WatchEvent,
  type WatchState,
} from "../../domain/watch/watch-state.js";

/** Everything the supervisor touches, injected (flow: `watch.flow.mmd`). */
export interface SupervisorDeps {
  readonly watcher: WatcherPort;
  readonly spawner: SpawnerPort;
  readonly terminal: TerminalPort;
  readonly timers: Timers;
  /** The only output of the supervisor: PT-BR status lines on stderr (REQ-WATCH-01). */
  readonly writeStderr: (text: string) => void;
  /** Subscribes to Ctrl+C; returns the unsubscribe. */
  readonly onInterrupt: (listener: () => void) => () => void;
}

/**
 * Runs the supervised loop until the user leaves it, and resolves with the exit code
 * (REQ-WATCH-01, -03, -04, -06, -07). The pure parts decide; this function applies the effects.
 */
export const runSupervisor = (plan: WatchPlan, deps: SupervisorDeps): Promise<number> =>
  new Promise<number>((resolve) => {
    const { timers } = deps;
    let state: WatchState = initialWatchState;
    let debounce: DebounceState = initialDebounce;
    let debounceTimer: unknown;
    let child: ChildHandle | undefined;
    let pendingPath: string | undefined;
    let finished = false;

    const say = (line: string): void => deps.writeStderr(`${line}\n`);

    const startChild = (): void => {
      const handle = deps.spawner.spawn(plan.childArgv);
      child = handle;
      dispatch({ type: "child-started" });
      void handle.exited.then((code) => {
        if (child !== handle) return;
        child = undefined;
        deps.terminal.restore();
        // A child stopped for a restart is not an outcome worth a summary line.
        if (!(state.phase === "stopping" && state.restartAfterStop)) say(exitSummaryLine(code));
        dispatch({ type: "child-exited" });
      });
    };

    const finish = async (code: number): Promise<void> => {
      if (finished) return;
      finished = true;
      watchHandle.close();
      unsubscribe();
      timers.clearTimeout(debounceTimer);
      const running = child;
      child = undefined;
      if (running !== undefined) {
        await running.stop();
        deps.terminal.restore();
      }
      resolve(code);
    };

    const apply = (effect: WatchEffect): void => {
      switch (effect.type) {
        case "none":
          return;
        case "start-child":
          if (pendingPath !== undefined) say(restartLine(pendingPath));
          pendingPath = undefined;
          startChild();
          return;
        case "stop-child":
          void child?.stop();
          return;
        case "exit":
          void finish(effect.code);
          return;
      }
    };

    function dispatch(event: WatchEvent): void {
      if (finished) return;
      const step = transition(state, event);
      state = step.state;
      apply(step.effect);
    }

    const armTimer = (): void => {
      timers.clearTimeout(debounceTimer);
      const due = dueAt(debounce);
      if (due === undefined) return;
      debounceTimer = timers.setTimeout(
        () => {
          const result = poll(debounce, timers.now());
          debounce = result.state;
          if (result.restart === undefined) return armTimer();
          pendingPath = result.restart.firstPath;
          dispatch({ type: "restart-due" });
        },
        Math.max(0, due - timers.now()),
      );
    };

    const watchHandle = deps.watcher.watch(
      plan.roots,
      (path) => {
        if (finished) return;
        debounce = onChange(debounce, path, timers.now());
        armTimer();
      },
      say,
    );
    const unsubscribe = deps.onInterrupt(() => dispatch({ type: "sigint", at: timers.now() }));

    say(startLine(plan.roots));
    startChild();
  });
