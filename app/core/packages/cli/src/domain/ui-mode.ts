/** How `ui` shows progress on stderr (REQ-PRES-07). */
export type UiMode = "animated" | "milestones" | "silent";

export interface UiModeFacts {
  readonly stderrIsTty: boolean;
  readonly ci: boolean;
  readonly verbose: boolean;
}

/**
 * Pure: an animated line only on a terminal outside CI; elsewhere one line per start, end and 10%
 * step with `--verbose`, and nothing without it. `--json` does not change it: stdout is untouched
 * either way and stderr follows these rows.
 */
export const decideUiMode = ({ stderrIsTty, ci, verbose }: UiModeFacts): UiMode =>
  stderrIsTty && !ci ? "animated" : verbose ? "milestones" : "silent";

/** The 10% marks crossed when a progress moves from `before` to `after` percent, in order. */
export const crossedMilestones = (before: number, after: number): readonly number[] => {
  const marks: number[] = [];
  for (let mark = Math.floor(before / 10) * 10 + 10; mark <= after; mark += 10) marks.push(mark);
  return marks;
};
