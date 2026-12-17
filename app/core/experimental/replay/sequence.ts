/** A finite, repeatable queue for the clock and ID values of a fixture (REQ-REPLAY-01). */
export const sequence = <T>(values: readonly T[]) => {
  let position = 0;
  return {
    /** The next value, or `undefined` once the fixture has no more. */
    next: (): T | undefined => (position < values.length ? values[position++] : undefined),
    used: (): number => position,
  };
};
