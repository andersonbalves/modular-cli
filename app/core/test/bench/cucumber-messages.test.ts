import { describe, expect, test } from "vitest";
import { reportFromMessages } from "../../bench/adapters/cucumber-messages.ts";

const time = (seconds: number) => ({ seconds, nanos: 0 });
const result = (status: string) => ({ status, duration: time(0) });

const messages = [
  {
    gherkinDocument: {
      uri: "features/a.feature",
      feature: {
        children: [
          { background: { id: "b" } },
          {
            scenario: {
              id: "s",
              location: { line: 9 },
              examples: [{ tableBody: [{ id: "r", location: { line: 14 } }] }],
            },
          },
        ],
      },
    },
  },
  {
    pickle: {
      id: "p",
      uri: "features/a.feature",
      astNodeIds: ["s", "r"],
      steps: [{ id: "ps", text: "executo" }],
    },
  },
  { testRunStarted: { timestamp: time(100) } },
  { testRunHookStarted: { id: "h", timestamp: time(100) } },
  {
    testRunHookFinished: {
      testRunHookStartedId: "h",
      timestamp: time(103),
      result: result("PASSED"),
    },
  },
  {
    testCase: {
      id: "c",
      pickleId: "p",
      testSteps: [
        { id: "t1", pickleStepId: "ps" },
        { id: "t2", hookId: "after" },
      ],
    },
  },
  { testCaseStarted: { id: "cs", testCaseId: "c", workerId: "1", timestamp: time(103) } },
  { testStepStarted: { testCaseStartedId: "cs", testStepId: "t1", timestamp: time(103) } },
  {
    testStepFinished: {
      testCaseStartedId: "cs",
      testStepId: "t1",
      timestamp: time(105),
      testStepResult: result("PASSED"),
    },
  },
  {
    attachment: {
      testCaseStartedId: "cs",
      mediaType: "application/vnd.modular-cli.exits+json",
      body: JSON.stringify([{ code: 0, signal: null }]),
    },
  },
  { testStepStarted: { testCaseStartedId: "cs", testStepId: "t2", timestamp: time(105) } },
  {
    testStepFinished: {
      testCaseStartedId: "cs",
      testStepId: "t2",
      timestamp: time(106),
      testStepResult: result("PASSED"),
    },
  },
  { testCaseFinished: { testCaseStartedId: "cs", timestamp: time(106) } },
  { testRunFinished: { success: true, timestamp: time(110) } },
];

describe("REQ-RUN-01 Cucumber message report", () => {
  const report = reportFromMessages(messages.map((item) => JSON.stringify(item)).join("\n"), 1);

  test("identifies an outline example by scenario and row location", () => {
    expect(report.cases).toEqual([
      {
        id: "features/a.feature:9:14",
        status: "passed",
        steps: [{ text: "executo", status: "passed" }],
        exits: [{ code: 0, signal: null }],
      },
    ]);
    expect(report).toMatchObject({ runner: "cucumber", success: true, totalMs: 10_000 });
  });

  test("separates suite setup, scenario and cleanup intervals", () => {
    expect(report.phases).toEqual([
      { phase: "setup", worker: "0", startMs: 0, endMs: 3000 },
      { phase: "cleanup", worker: "1", startMs: 5000, endMs: 6000 },
      { phase: "scenario", worker: "1", startMs: 3000, endMs: 5000 },
    ]);
  });
});

describe("REQ-RUN-02 safe step diagnostics", () => {
  test("keeps the cause, drops the stack and redacts secrets", () => {
    const failing = messages.map((item) =>
      item.testStepFinished?.testStepId === "t1"
        ? {
            testStepFinished: {
              ...item.testStepFinished,
              testStepResult: {
                status: "FAILED",
                message: "AssertionError: token=s3cr3t-value\n    at Object.<anonymous> (x.ts:1)",
              },
            },
          }
        : item,
    );
    const report = reportFromMessages(failing.map((item) => JSON.stringify(item)).join("\n"), 1);
    expect(report.cases[0]?.steps[0]?.message).toBe("AssertionError: token=[redigido]");
  });
});
