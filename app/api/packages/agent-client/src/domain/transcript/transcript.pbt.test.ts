import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialTranscript, reduceTranscript, type TranscriptEvent } from "./transcript.js";

const opened = reduceTranscript(initialTranscript, { type: "opened", sessionId: "s" });
const chunk = (text: string): TranscriptEvent => ({
  type: "update",
  sessionId: "s",
  update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
});

/** Cuts `text` at the given (sorted, deduplicated) positions. */
const split = (text: string, cuts: readonly number[]): string[] => {
  const points = [...new Set(cuts.map((cut) => cut % (text.length + 1)))].toSorted((a, b) => a - b);
  const parts: string[] = [];
  let start = 0;
  for (const point of [...points, text.length]) {
    parts.push(text.slice(start, point));
    start = point;
  }
  return parts.filter((part) => part !== "");
};

describe("REQ-AGENT-04 transcript (property)", () => {
  test("splitting a message into chunks differently yields the same text", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 60 }),
        fc.array(fc.nat(), { maxLength: 8 }),
        fc.array(fc.nat(), { maxLength: 8 }),
        (text, cutsA, cutsB) => {
          const a = split(text, cutsA).map(chunk).reduce(reduceTranscript, opened);
          const b = split(text, cutsB).map(chunk).reduce(reduceTranscript, opened);
          expect(a.entries).toEqual(b.entries);
          expect(a.entries[0]).toMatchObject({ text });
        },
      ),
    );
  });

  test("the same events reduced twice give equal transcripts", () => {
    const event = fc.oneof(
      fc.string({ maxLength: 8 }).map(chunk),
      fc.constant<TranscriptEvent>({
        type: "update",
        sessionId: "s",
        update: { sessionUpdate: "tool_call", toolCallId: "t", title: "x" },
      }),
      fc.constant<TranscriptEvent>({
        type: "update",
        sessionId: "s",
        update: { sessionUpdate: "plan", entries: [] },
      }),
      fc.constant<TranscriptEvent>({ type: "update", sessionId: "other", update: {} }),
      fc.constant<TranscriptEvent>({ type: "notice", level: "info", text: "n" }),
    );
    fc.assert(
      fc.property(fc.array(event, { maxLength: 20 }), (events) => {
        expect(events.reduce(reduceTranscript, opened)).toEqual(
          events.reduce(reduceTranscript, opened),
        );
      }),
    );
  });

  test("entry ids are unique", () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 4 }).map(chunk), { maxLength: 15 }), (events) => {
        const ids = events.reduce(reduceTranscript, opened).entries.map((entry) => entry.id);
        expect(new Set(ids).size).toBe(ids.length);
      }),
    );
  });
});
