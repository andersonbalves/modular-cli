import type { UiHostPort, UiSession, UiSessionRequest } from "@modular-cli/engine";
import type { ProgressHandle, ProgressOptions, SpinnerHandle } from "@modular-cli/sdk";
import {
  SPINNER_FRAMES,
  SPINNER_INTERVAL_MS,
  initialProgress,
  isDeterminate,
  percentOf,
  progressLine,
  reduceProgress,
  sanitize,
  truncate,
  type ProgressEvent,
  type ProgressState,
} from "@modular-cli/ui-core";
import { crossedMilestones, decideUiMode, type UiMode } from "../../../domain/ui-mode.js";
import { createStderrCoordinator, type StderrCoordinator } from "./stderr-coordinator.js";

/** Facts the shell reads once from its process. */
export interface UiFacts {
  readonly stderrIsTty: boolean;
  readonly ci: boolean;
  /** `process.stderr.columns`; 80 when unknown. */
  readonly columns?: number | undefined;
}

export interface UiTimers {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

/** Everything the adapter touches, injected so a test drives it with a fake terminal, clock and timers. */
export interface UiRuntime {
  readonly write: (text: string) => void;
  readonly facts: UiFacts;
  readonly now: () => number;
  readonly timers: UiTimers;
}

/** Progress redraws at most 10 per second between ticks (design D4). */
const PROGRESS_REDRAW_MS = 100;
const DEFAULT_WIDTH = 80;

const SUCCESS_MARK = "✔";
const FAILURE_MARK = "✖";

/** One line of addon text: sanitized and without line breaks, so it can never move the cursor. */
const oneLine = (text: unknown): string =>
  typeof text === "string" ? sanitize(text).replaceAll(/\s+/gu, " ").trim() : "";

interface Entry {
  readonly kind: "spinner" | "progress";
  label: string;
  state: ProgressState;
  closed: boolean;
  lastPercent: number;
}

/**
 * The `ui` of one headless command and the stderr it shares with the logger (REQ-PRES-06 to
 * REQ-PRES-10). Nothing here throws, writes to stdout or changes the command's outcome.
 */
export const createUiSession = (runtime: UiRuntime, request: UiSessionRequest): UiSession => {
  const mode: UiMode = decideUiMode({
    stderrIsTty: runtime.facts.stderrIsTty,
    ci: runtime.facts.ci,
    verbose: request.verbose,
  });
  const coordinator: StderrCoordinator = createStderrCoordinator(runtime.write);
  const width = Math.max(10, (runtime.facts.columns ?? DEFAULT_WIDTH) - 1);
  const open: Entry[] = [];
  let frame = 0;
  let lastDraw = Number.NEGATIVE_INFINITY;
  let ticker: unknown;
  let closed = false;

  const guard =
    <Args extends unknown[]>(action: (...args: Args) => void) =>
    (...args: Args): void => {
      try {
        action(...args);
      } catch {
        // `ui` never changes a command's result (REQ-PRES-09).
      }
    };

  const current = (): Entry | undefined => open[open.length - 1];

  const lineOf = (entry: Entry): string =>
    entry.kind === "spinner"
      ? truncate(`${SPINNER_FRAMES[frame % SPINNER_FRAMES.length]} ${entry.label}`, width)
      : progressLine(
          { value: entry.state.value, total: entry.state.total, label: entry.label },
          width,
          frame,
        );

  const draw = (): void => {
    const entry = current();
    if (entry === undefined) return coordinator.clear();
    lastDraw = runtime.now();
    coordinator.show(lineOf(entry));
  };

  const startTicker = (): void => {
    if (ticker !== undefined) return;
    ticker = runtime.timers.setInterval(
      guard(() => {
        frame += 1;
        draw();
      }),
      SPINNER_INTERVAL_MS,
    );
  };

  const stopTicker = (): void => {
    if (ticker === undefined) return;
    runtime.timers.clearInterval(ticker);
    ticker = undefined;
  };

  const log = (text: string): void => coordinator.log(`${text}\n`);

  const begin = (entry: Entry): void => {
    open.push(entry);
    if (mode === "animated") {
      startTicker();
      draw();
    } else if (mode === "milestones") log(`${entry.label}: iniciado`);
  };

  /** Ends an entry: its line goes, and a final line stays when there is a text to keep. */
  const end = (entry: Entry, outcome: "done" | "failed" | "stopped", text?: string): void => {
    if (entry.closed) return;
    entry.closed = true;
    open.splice(open.indexOf(entry), 1);
    const kept = oneLine(text);
    if (mode === "animated") {
      coordinator.clear();
      if (kept !== "") log(`${outcome === "failed" ? FAILURE_MARK : SUCCESS_MARK} ${kept}`);
      if (open.length === 0) {
        stopTicker();
        coordinator.restoreCursor();
      } else draw();
    } else if (mode === "milestones") {
      const summary =
        outcome === "done" ? "concluído" : outcome === "failed" ? "falhou" : "encerrado";
      log(`${entry.label}: ${kept === "" ? summary : kept}`);
    }
  };

  const announceMilestones = (entry: Entry): void => {
    if (mode !== "milestones" || !isDeterminate(entry.state.total)) return;
    const percent = percentOf(entry.state.value, entry.state.total);
    for (const mark of crossedMilestones(entry.lastPercent, percent))
      log(`${entry.label}: ${mark}%`);
    entry.lastPercent = Math.max(entry.lastPercent, percent);
  };

  const redrawThrottled = (): void => {
    if (mode === "animated" && runtime.now() - lastDraw >= PROGRESS_REDRAW_MS) draw();
  };

  const spinner = (label: string): SpinnerHandle => {
    const entry: Entry = {
      kind: "spinner",
      label: oneLine(label),
      state: initialProgress(undefined),
      closed: false,
      lastPercent: 0,
    };
    guard(() => (closed ? undefined : begin(entry)))();
    const alive = (): boolean => !closed && !entry.closed;
    return {
      update: guard((next: string) => {
        if (!alive()) return;
        entry.label = oneLine(next);
        redrawThrottled();
      }),
      succeed: guard((text?: string) => alive() && end(entry, "done", text ?? entry.label)),
      fail: guard((text?: string) => alive() && end(entry, "failed", text ?? entry.label)),
      stop: guard(() => alive() && end(entry, "stopped")),
    };
  };

  const progress = (options: ProgressOptions): ProgressHandle => {
    const entry: Entry = {
      kind: "progress",
      label: oneLine(options?.label ?? "progresso"),
      state: initialProgress(options?.total, oneLine(options?.label)),
      closed: false,
      lastPercent: 0,
    };
    guard(() => (closed ? undefined : begin(entry)))();
    const apply = (event: ProgressEvent): void => {
      if (closed || entry.closed) return;
      entry.state = reduceProgress(entry.state, event);
      if (event.type === "set" && event.label !== undefined) entry.label = oneLine(event.label);
      if (event.type === "advance" || event.type === "set") {
        announceMilestones(entry);
        redrawThrottled();
      }
    };
    return {
      advance: guard((n?: number) =>
        apply({ type: "advance", ...(n === undefined ? {} : { by: n }) }),
      ),
      set: guard((value: number, label?: string) =>
        apply({ type: "set", value, ...(label === undefined ? {} : { label }) }),
      ),
      done: guard(() => {
        if (closed || entry.closed) return;
        entry.state = reduceProgress(entry.state, { type: "done" });
        end(entry, "done");
      }),
      fail: guard(() => {
        if (closed || entry.closed) return;
        entry.state = reduceProgress(entry.state, { type: "fail" });
        end(entry, "failed");
      }),
    };
  };

  /** Closes every open handle, clears the line and restores the cursor; idempotent (REQ-PRES-08, REQ-PRES-10). */
  const close = guard(() => {
    if (closed) return;
    closed = true;
    request.signal.removeEventListener("abort", close);
    stopTicker();
    open.length = 0;
    coordinator.clear();
    coordinator.restoreCursor();
  });
  if (request.signal.aborted) close();
  else request.signal.addEventListener("abort", close, { once: true });

  return { ui: { spinner, progress }, writeStderr: guard(coordinator.log), close };
};

/** The `UiHostPort` the composition root hands to the engine. */
export const createUiHost = (runtime: UiRuntime): UiHostPort => ({
  open: async (request) => createUiSession(runtime, request),
});
