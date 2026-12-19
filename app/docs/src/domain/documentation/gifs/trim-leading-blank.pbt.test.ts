import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { trimLeadingBlank, type CastEvent } from "./trim-leading-blank.ts";

/** A recording: chunks at increasing times; the screen is the visible text so far. */
const recording = fc
  .array(
    fc.record({
      gap: fc.double({ min: 0, max: 2, noNaN: true }),
      data: fc.oneof(fc.constant("\x1b[2J"), fc.constant(" "), fc.string({ minLength: 1 })),
    }),
    { maxLength: 12 },
  )
  .map((chunks) => {
    let time = 0;
    let text = "";
    const events: CastEvent[] = [];
    const screens: string[] = [];
    for (const { gap, data } of chunks) {
      time += gap;
      events.push([time, "o", data]);
      text += data.replaceAll("\x1b[2J", "");
      screens.push(text);
    }
    return { events, screens };
  });

describe("REQ-GIF-03 trimLeadingBlank properties", () => {
  it("keeps every byte, starts at 0 and paints in the first event", () => {
    fc.assert(
      fc.property(recording, ({ events, screens }) => {
        const trimmed = trimLeadingBlank(events, screens);
        const bytes = (list: readonly CastEvent[]) => list.map(([, , data]) => data).join("");
        expect(bytes(trimmed)).toBe(bytes(events));
        const painted = screens.findIndex((screen) => screen.trim() !== "");
        if (painted < 0) {
          expect(trimmed).toEqual(events);
          return;
        }
        expect(trimmed[0]?.[0]).toBe(0);
        expect(trimmed.length).toBe(events.length - painted);
        const times = trimmed.map(([time]) => time);
        expect(times.every((time, index) => index === 0 || time >= times[index - 1]!)).toBe(true);
      }),
    );
  });
});
