import { err, ok, type Result } from "neverthrow";
import type { Scenario } from "./scenario.ts";

export type CaptureFailure = Readonly<{
  kind: "unsafe-output" | "unexpected-exit" | "missing-state";
  reason: string;
}>;
export type Progress = Readonly<{ next: number }>;
export type Observation = Readonly<{
  exitCode: number | null;
  stdout: string;
  stderr: string;
  screens: readonly string[];
}>;
export type SafeCapture = Readonly<{ stdout: string; stderr: string; screens: readonly string[] }>;

/** Each input is a complete rendered terminal state, not a process output chunk. */
export function advance(
  expected: readonly string[],
  progress: Progress,
  visible: string,
): Progress {
  let next = progress.next;
  let position = 0;
  while (next < expected.length) {
    const match = visible.indexOf(expected[next] ?? "", position);
    if (match < 0) break;
    position = match + (expected[next]?.length ?? 0);
    next++;
  }
  return { next };
}

/** Reject control sequences capable of changing terminal state outside rendering, and known secrets. */
export function isSafe(text: string, secrets: readonly string[]): boolean {
  // Permit ordinary whitespace and CSI sequences used for colour and cursor movement only.
  const withoutCsi = text.replace(/\x1b\[[0-9;?]*[ABCDEFGHJKSTfmhl]/g, "");
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(withoutCsi)) return false;
  if (
    /(?:npm_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(
      text,
    )
  )
    return false;
  return secrets.every((secret) => secret.length === 0 || !text.includes(secret));
}

export function validate(
  scenario: Scenario,
  observation: Observation,
  secrets: readonly string[] = [],
): Result<SafeCapture, CaptureFailure> {
  if (
    ![observation.stdout, observation.stderr, ...observation.screens].every((value) =>
      isSafe(value, secrets),
    )
  ) {
    return err({
      kind: "unsafe-output",
      reason: "output contains forbidden control sequences or sensitive data",
    });
  }
  if (observation.exitCode !== scenario.exitCode)
    return err({ kind: "unexpected-exit", reason: "unexpected exit status" });
  const visible =
    scenario.mode === "static" ? [observation.stdout, observation.stderr] : observation.screens;
  const progress = visible.reduce((state, screen) => advance(scenario.expected, state, screen), {
    next: 0,
  });
  if (progress.next !== scenario.expected.length)
    return err({
      kind: "missing-state",
      reason: `expected state ${progress.next + 1} was not observed`,
    });
  return ok({
    stdout: observation.stdout,
    stderr: observation.stderr,
    screens: [...observation.screens],
  });
}
