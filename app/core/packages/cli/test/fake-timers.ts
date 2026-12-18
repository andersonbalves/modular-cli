import type { Timers } from "../src/domain/watch/watch-ports.js";

/** A manual clock for tests of the watch adapters and the supervisor. */
export const createFakeTimers = (): Timers & {
  readonly advance: (ms: number) => void;
  readonly pending: () => number;
} => {
  let now = 0;
  let nextId = 1;
  const timeouts = new Map<number, { at: number; run: () => void }>();
  const intervals = new Map<number, { every: number; next: number; run: () => void }>();
  return {
    now: () => now,
    setTimeout: (run, ms) => {
      const id = nextId++;
      timeouts.set(id, { at: now + ms, run });
      return id;
    },
    clearTimeout: (id) => void timeouts.delete(id as number),
    setInterval: (run, every) => {
      const id = nextId++;
      intervals.set(id, { every, next: now + every, run });
      return id;
    },
    clearInterval: (id) => void intervals.delete(id as number),
    pending: () => timeouts.size + intervals.size,
    advance: (ms) => {
      const target = now + ms;
      for (;;) {
        const due = [
          ...[...timeouts].map(([id, t]) => ({ id, at: t.at, kind: "t" as const })),
          ...[...intervals].map(([id, t]) => ({ id, at: t.next, kind: "i" as const })),
        ]
          .filter((entry) => entry.at <= target)
          .sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        now = due.at;
        if (due.kind === "t") {
          const timer = timeouts.get(due.id);
          timeouts.delete(due.id);
          timer?.run();
        } else {
          const timer = intervals.get(due.id);
          if (timer !== undefined) {
            timer.next += timer.every;
            timer.run();
          }
        }
      }
      now = target;
    },
  };
};
