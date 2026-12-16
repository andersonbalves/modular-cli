import type { CaseResult, Exit, SuiteReport } from "./suite-report.ts";

export interface ParityDiff {
  readonly id: string;
  readonly reason: string;
}

const exitsOf = (exits: readonly Exit[]): string =>
  JSON.stringify(exits.map(({ code, signal }) => `${code}/${signal}`).sort());

const stepsOf = ({ steps }: CaseResult): string =>
  JSON.stringify(steps.map(({ text, status }) => [text, status]));

const failureOf = (runner: string, result: CaseResult): string => {
  const step = result.steps.find(({ status }) => status !== "passed" && status !== "skipped")?.text;
  return `${runner}: ${result.status}${step === undefined ? "" : ` at "${step}"`}`;
};

const caseDiff = (
  id: string,
  sides: readonly (readonly [string, readonly CaseResult[]])[],
): readonly string[] => {
  const structural = sides.flatMap(([runner, found]) => {
    if (found.length === 0) return [`missing in ${runner}`];
    return found.length > 1 ? [`duplicated in ${runner}`] : [];
  });
  if (structural.length > 0) return structural;
  const [left, right] = sides.map(([, found]) => found[0]!);
  const failures = sides.flatMap(([runner, found]) =>
    found[0]!.status === "passed" ? [] : [failureOf(runner, found[0]!)],
  );
  return [
    ...failures,
    ...(stepsOf(left!) === stepsOf(right!) ? [] : ["steps differ"]),
    ...(exitsOf(left!.exits) === exitsOf(right!.exits) ? [] : ["process exits differ"]),
  ];
};

/**
 * Every reason the two runs are not at parity (REQ-RUN-02). A case that did not pass is a reason
 * even when both runners agree: nothing undefined, skipped or ambiguous goes unnoticed.
 */
export const pair = (left: SuiteReport, right: SuiteReport): readonly ParityDiff[] => {
  const sides = [left, right].map(
    (report) => [report.runner, Map.groupBy(report.cases, ({ id }) => id)] as const,
  );
  const ids = [...new Set(sides.flatMap(([, cases]) => [...cases.keys()]))].sort();
  return ids.flatMap((id) =>
    caseDiff(
      id,
      sides.map(([runner, cases]) => [runner, cases.get(id) ?? []] as const),
    ).map((reason) => ({ id, reason })),
  );
};
