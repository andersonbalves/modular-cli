import type { UiPort } from "../../domain/ports/ui-port.js";

/** One `ui` call, in call order. Optional arguments the addon left out are left out here too. */
export type UiEvent =
  | { readonly type: "spinner.start"; readonly label: string }
  | { readonly type: "spinner.update"; readonly label: string }
  | { readonly type: "spinner.succeed"; readonly text?: string }
  | { readonly type: "spinner.fail"; readonly text?: string }
  | { readonly type: "spinner.stop" }
  | { readonly type: "progress.start"; readonly total: number; readonly label?: string }
  | { readonly type: "progress.advance"; readonly by?: number }
  | { readonly type: "progress.set"; readonly value: number; readonly label?: string }
  | { readonly type: "progress.done" }
  | { readonly type: "progress.fail" };

/** A `UiPort` that records its calls and writes nothing (REQ-TKIT-02). */
export const createUiFake = (events: UiEvent[]): UiPort => ({
  spinner: (label) => {
    events.push({ type: "spinner.start", label });
    return {
      update: (next) => void events.push({ type: "spinner.update", label: next }),
      succeed: (text) =>
        void events.push({ type: "spinner.succeed", ...(text === undefined ? {} : { text }) }),
      fail: (text) =>
        void events.push({ type: "spinner.fail", ...(text === undefined ? {} : { text }) }),
      stop: () => void events.push({ type: "spinner.stop" }),
    };
  },
  progress: ({ total, label }) => {
    events.push({ type: "progress.start", total, ...(label === undefined ? {} : { label }) });
    return {
      advance: (by) =>
        void events.push({ type: "progress.advance", ...(by === undefined ? {} : { by }) }),
      set: (value, next) =>
        void events.push({
          type: "progress.set",
          value,
          ...(next === undefined ? {} : { label: next }),
        }),
      done: () => void events.push({ type: "progress.done" }),
      fail: () => void events.push({ type: "progress.fail" }),
    };
  },
});
