import { describe, expect, it } from "vitest";
import { trimLeadingBlank, type CastEvent } from "./trim-leading-blank.ts";

const blank = "\n\n";

describe("REQ-GIF-03 trimLeadingBlank", () => {
  it("drops the empty frames before the first paint", () => {
    const events: CastEvent[] = [
      [0.1, "o", "\x1b[?25l"],
      [0.9, "o", "\x1b[2J"],
      [1.2, "o", "Stack"],
      [1.5, "o", " more"],
    ];
    const screens = [blank, blank, "Stack\n\n", "Stack more\n\n"];
    expect(trimLeadingBlank(events, screens)).toEqual([
      [0, "o", "\x1b[?25l\x1b[2JStack"],
      [0.30000000000000004, "o", " more"],
    ]);
  });

  it("keeps a recording that paints from the first chunk", () => {
    const events: CastEvent[] = [
      [0.4, "o", "Hi"],
      [0.6, "o", "!"],
    ];
    const trimmed = trimLeadingBlank(events, ["Hi", "Hi!"]);
    expect(trimmed.map(([, , data]) => data)).toEqual(["Hi", "!"]);
    expect(trimmed[0]?.[0]).toBe(0);
  });

  it("leaves a recording that never paints unchanged", () => {
    const events: CastEvent[] = [[0.2, "o", "\x1b[2J"]];
    expect(trimLeadingBlank(events, [blank])).toEqual(events);
    expect(trimLeadingBlank([], [])).toEqual([]);
  });
});
