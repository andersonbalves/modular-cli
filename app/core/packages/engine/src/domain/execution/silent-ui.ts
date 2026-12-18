import type { ProgressHandle, SpinnerHandle, UiPort } from "@modular-cli/sdk";

const silentSpinner: SpinnerHandle = {
  update: () => {},
  succeed: () => {},
  fail: () => {},
  stop: () => {},
};

const silentProgress: ProgressHandle = {
  advance: () => {},
  set: () => {},
  done: () => {},
  fail: () => {},
};

/** A `ui` that draws nothing: the default when the shell offers no progress surface (REQ-PRES-09). */
export const silentUi: UiPort = {
  spinner: () => silentSpinner,
  progress: () => silentProgress,
};
