import { errAsync, okAsync } from "neverthrow";
import { describe, expect, test } from "vitest";
import { sdkErrors } from "../../domain/errors/error-codes.js";
import { createCounterClock } from "./clock.js";
import { createTelemetryFake, type EventCapture, type SpanCapture } from "./telemetry-fake.js";

const setup = () => {
  const events: EventCapture[] = [];
  const spans: SpanCapture[] = [];
  return { events, spans, ...createTelemetryFake(events, spans, createCounterClock(10)) };
};

describe("REQ-PORT-06 telemetry fake", () => {
  test("captures events with their delivery", async () => {
    const { port, events } = setup();
    port.track("a", { x: 1 });
    await port.trackImmediate("b");
    expect(events).toEqual([
      { name: "a", delivery: "fire-and-forget", attributes: { x: 1 } },
      { name: "b", delivery: "immediate", attributes: {} },
    ]);
  });

  test("nests spans and records status, attributes and events", async () => {
    const { port, spans } = setup();
    await port.span("outer", (handle) => {
      handle.setAttribute("k", "v");
      handle.addEvent("e");
      return port.span("inner", () => okAsync(1));
    });
    expect(spans.map((s) => [s.id, s.name, s.parent, s.status])).toEqual([
      ["span-1", "outer", null, "ok"],
      ["span-2", "inner", "span-1", "ok"],
    ]);
    expect(spans[0]).toMatchObject({
      attributes: { k: "v" },
      events: [{ name: "e", attributes: {} }],
      startedAt: 10,
      endedAt: 13,
    });
  });

  test("marks a failed or throwing span as error", async () => {
    const { port, spans } = setup();
    const error = sdkErrors.noSession();
    await port.span("failed", () => errAsync(error));
    expect(() =>
      port.span("thrown", () => {
        throw new Error("x");
      }),
    ).toThrow("x");
    expect(spans.map((s) => s.status)).toEqual(["error", "error"]);
    expect(spans[0]?.attributes).toEqual({
      "error.category": error.category,
      "error.code": error.code,
    });
  });
});
