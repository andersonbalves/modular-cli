/** Reduces the NDJSON of `cucumber-js --format message` to a suite report. */
import { excerpt } from "../../acceptance/steps/support/redact.ts";
import type { Interval } from "../domain/phases.ts";
import type { CaseResult, Exit, Status, StepResult, SuiteReport } from "../domain/suite-report.ts";

export const EXITS_MEDIA_TYPE = "application/vnd.modular-cli.exits+json";

interface Time {
  readonly seconds: number;
  readonly nanos: number;
}
interface Located {
  readonly id: string;
  readonly location: { readonly line: number };
}
interface ScenarioNode extends Located {
  readonly examples?: readonly { readonly tableBody?: readonly Located[] }[];
}
interface Child {
  readonly scenario?: ScenarioNode;
  readonly rule?: { readonly children: readonly Child[] };
}
interface Envelope {
  readonly gherkinDocument?: { readonly feature?: { readonly children: readonly Child[] } };
  readonly pickle?: {
    readonly id: string;
    readonly uri: string;
    readonly astNodeIds: readonly string[];
    readonly steps: readonly { readonly id: string; readonly text: string }[];
  };
  readonly testRunStarted?: { readonly timestamp: Time };
  readonly testRunFinished?: { readonly timestamp: Time; readonly success: boolean };
  readonly testRunHookStarted?: {
    readonly id: string;
    readonly workerId?: string;
    readonly timestamp: Time;
  };
  readonly testRunHookFinished?: {
    readonly testRunHookStartedId: string;
    readonly timestamp: Time;
  };
  readonly testCase?: {
    readonly id: string;
    readonly pickleId: string;
    readonly testSteps: readonly { readonly id: string; readonly pickleStepId?: string }[];
  };
  readonly testCaseStarted?: {
    readonly id: string;
    readonly testCaseId: string;
    readonly workerId?: string;
    readonly timestamp: Time;
  };
  readonly testCaseFinished?: { readonly testCaseStartedId: string; readonly timestamp: Time };
  readonly testStepStarted?: {
    readonly testCaseStartedId: string;
    readonly testStepId: string;
    readonly timestamp: Time;
  };
  readonly testStepFinished?: {
    readonly testCaseStartedId: string;
    readonly testStepId: string;
    readonly timestamp: Time;
    readonly testStepResult: { readonly status: string; readonly message?: string };
  };
  readonly attachment?: {
    readonly testCaseStartedId?: string;
    readonly mediaType: string;
    readonly body: string;
  };
}

const millis = (time: Time): number => time.seconds * 1000 + time.nanos / 1e6;
/** The cause without the stack, redacted like every other diagnostic. */
const diagnosticOf = (message: string): string => excerpt(message.split("\n    at ")[0]!, []);
const statusOf = (status: string): Status => status.toLowerCase() as Status;

const linesOf = (children: readonly Child[]): [string, number][] =>
  children.flatMap(({ scenario, rule }) => {
    if (rule !== undefined) return linesOf(rule.children);
    if (scenario === undefined) return [];
    const rows = (scenario.examples ?? []).flatMap((examples) => examples.tableBody ?? []);
    return [scenario, ...rows].map(({ id, location }): [string, number] => [id, location.line]);
  });

interface Running {
  readonly worker: string;
  readonly startMs: number;
  readonly testCaseId: string;
  readonly steps: StepResult[];
  readonly exits: Exit[];
  readonly statuses: Status[];
  cleanupStartMs?: number;
  stepStartMs: number;
}

const worst = (statuses: readonly Status[]): Status =>
  (["failed", "ambiguous", "undefined", "pending", "skipped"] as const).find((status) =>
    statuses.includes(status),
  ) ?? "passed";

export const reportFromMessages = (ndjson: string, workers: number): SuiteReport => {
  const lines = new Map<string, number>();
  const pickles = new Map<string, NonNullable<Envelope["pickle"]>>();
  const testCases = new Map<string, NonNullable<Envelope["testCase"]>>();
  const hooks = new Map<string, { worker: string; startMs: number }>();
  const running = new Map<string, Running>();
  const cases: CaseResult[] = [];
  const phases: Interval[] = [];
  let origin = 0;
  let totalMs = 0;
  let success = false;
  let scenarioSeen = false;
  const since = (time: Time): number => millis(time) - origin;

  for (const line of ndjson.split("\n")) {
    if (line.trim() === "") continue;
    const envelope = JSON.parse(line) as Envelope;
    const {
      gherkinDocument,
      pickle,
      testCase,
      testRunHookStarted: hookStart,
      testRunHookFinished: hookEnd,
      testCaseStarted: caseStart,
      testCaseFinished: caseEnd,
      testStepStarted: stepStart,
      testStepFinished: stepEnd,
      attachment,
    } = envelope;
    for (const [id, at] of linesOf(gherkinDocument?.feature?.children ?? [])) lines.set(id, at);
    if (pickle !== undefined) pickles.set(pickle.id, pickle);
    if (testCase !== undefined) testCases.set(testCase.id, testCase);
    if (envelope.testRunStarted !== undefined) origin = millis(envelope.testRunStarted.timestamp);
    if (envelope.testRunFinished !== undefined) {
      totalMs = since(envelope.testRunFinished.timestamp);
      success = envelope.testRunFinished.success;
    }
    if (hookStart !== undefined)
      hooks.set(hookStart.id, {
        worker: hookStart.workerId ?? "0",
        startMs: since(hookStart.timestamp),
      });
    if (hookEnd !== undefined) {
      const { worker, startMs } = hooks.get(hookEnd.testRunHookStartedId)!;
      // BeforeAll runs before any scenario of its worker; whatever comes later is AfterAll.
      phases.push({
        phase: scenarioSeen ? "teardown" : "setup",
        worker,
        startMs,
        endMs: since(hookEnd.timestamp),
      });
    }
    if (caseStart !== undefined) {
      scenarioSeen = true;
      running.set(caseStart.id, {
        worker: caseStart.workerId ?? "0",
        startMs: since(caseStart.timestamp),
        testCaseId: caseStart.testCaseId,
        steps: [],
        exits: [],
        statuses: [],
        stepStartMs: 0,
      });
    }
    if (stepStart !== undefined)
      running.get(stepStart.testCaseStartedId)!.stepStartMs = since(stepStart.timestamp);
    if (stepEnd !== undefined) {
      const state = running.get(stepEnd.testCaseStartedId)!;
      const { pickleId, testSteps } = testCases.get(state.testCaseId)!;
      const pickleStepId = testSteps.find((step) => step.id === stepEnd.testStepId)?.pickleStepId;
      const { status, message } = stepEnd.testStepResult;
      state.statuses.push(statusOf(status));
      if (pickleStepId === undefined) state.cleanupStartMs ??= state.stepStartMs;
      else {
        const { text } = pickles.get(pickleId)!.steps.find((step) => step.id === pickleStepId)!;
        state.steps.push({
          text,
          status: statusOf(status),
          ...(message === undefined ? {} : { message: diagnosticOf(message) }),
        });
      }
    }
    if (attachment?.mediaType === EXITS_MEDIA_TYPE && attachment.testCaseStartedId !== undefined)
      running
        .get(attachment.testCaseStartedId)!
        .exits.push(...(JSON.parse(attachment.body) as Exit[]));
    if (caseEnd !== undefined) {
      const state = running.get(caseEnd.testCaseStartedId)!;
      const { uri, astNodeIds } = pickles.get(testCases.get(state.testCaseId)!.pickleId)!;
      const endMs = since(caseEnd.timestamp);
      const cleanup = state.cleanupStartMs ?? endMs;
      if (state.cleanupStartMs !== undefined)
        phases.push({ phase: "cleanup", worker: state.worker, startMs: cleanup, endMs });
      phases.push({
        phase: "scenario",
        worker: state.worker,
        startMs: state.startMs,
        endMs: cleanup,
      });
      cases.push({
        id: [uri, ...astNodeIds.map((id) => lines.get(id))].join(":"),
        status: worst(state.statuses),
        steps: state.steps,
        exits: state.exits,
      });
    }
  }
  return { runner: "cucumber", workers, success, totalMs, phases, cases };
};
