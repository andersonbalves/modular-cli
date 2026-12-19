/** One asciicast v2 output event: seconds since start, `"o"`, the bytes written. */
export type CastEvent = readonly [number, "o", string];

/**
 * Drop the time before the command paints anything (REQ-GIF-03). `screens[i]` is the visible screen
 * after `events[i]`. The chunks before the first non-blank screen are merged into it, so their cursor
 * and mode escapes still apply, and every time is rebased so that event starts at 0.
 */
export function trimLeadingBlank(
  events: readonly CastEvent[],
  screens: readonly string[],
): readonly CastEvent[] {
  const first = screens.findIndex((screen) => screen.trim() !== "");
  const painted = events[first];
  if (first < 0 || painted === undefined) return events;
  const start = painted[0];
  const merged = events
    .slice(0, first + 1)
    .map(([, , data]) => data)
    .join("");
  return [
    [0, "o", merged],
    ...events.slice(first + 1).map(([time, , data]): CastEvent => [time - start, "o", data]),
  ];
}
