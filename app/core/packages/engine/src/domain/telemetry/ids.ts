/** W3C trace context sizes: 128-bit trace id and 64-bit span id, as lowercase hex. */
export const TRACE_ID_BYTES = 16;
export const SPAN_ID_BYTES = 8;

const TRACE_ID = /^[0-9a-f]{32}$/;
const SPAN_ID = /^[0-9a-f]{16}$/;

/** A valid trace or span id is not all zeros (W3C). */
const nonZero = (hex: string): boolean => /[1-9a-f]/.test(hex);

export const isTraceId = (value: string): boolean => TRACE_ID.test(value) && nonZero(value);
export const isSpanId = (value: string): boolean => SPAN_ID.test(value) && nonZero(value);

/** Draws ids from an injected source of random hex until one is valid (all-zero ids are invalid). */
export const newTraceId = (randomHex: (bytes: number) => string): string => {
  let candidate = randomHex(TRACE_ID_BYTES);
  while (!isTraceId(candidate)) candidate = randomHex(TRACE_ID_BYTES);
  return candidate;
};

export const newSpanId = (randomHex: (bytes: number) => string): string => {
  let candidate = randomHex(SPAN_ID_BYTES);
  while (!isSpanId(candidate)) candidate = randomHex(SPAN_ID_BYTES);
  return candidate;
};
