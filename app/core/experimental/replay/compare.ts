/** Pure comparison of synthetic replay observations (REQ-REPLAY-01). */

export interface EffectRequest {
  readonly effect: string;
  readonly input: unknown;
}

export interface Observation {
  readonly effects: readonly EffectRequest[];
  readonly result: unknown;
}

export type Comparison =
  | { readonly kind: "match" }
  | { readonly kind: "divergence"; readonly index: number; readonly path: string };

/** Keys that come from data rather than the format could carry anything, so they are never echoed. */
const segment = (key: string): string => (/^[A-Za-z_]\w{0,39}$/.test(key) ? key : "[key]");

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Path of the first difference, walking keys in code unit order; `undefined` when equal. */
const difference = (expected: unknown, observed: unknown, path: string): string | undefined => {
  if (Array.isArray(expected) && Array.isArray(observed)) {
    for (let i = 0; i < Math.max(expected.length, observed.length); i += 1) {
      const found = difference(expected[i], observed[i], `${path}[${i}]`);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (isObject(expected) && isObject(observed)) {
    for (const key of [...new Set([...Object.keys(expected), ...Object.keys(observed)])].sort()) {
      const found = difference(expected[key], observed[key], `${path}.${segment(key)}`);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  return Object.is(expected, observed) ? undefined : path;
};

/** Effects are compared in order, including exhaustion on either side, and then the final result. */
export const compare = (expected: Observation, observed: Observation): Comparison => {
  const length = Math.max(expected.effects.length, observed.effects.length);
  for (let index = 0; index < length; index += 1) {
    const before = expected.effects[index];
    const after = observed.effects[index];
    const path = `effects[${index}]`;
    const found =
      before === undefined || after === undefined
        ? path
        : difference(
            { effect: before.effect, input: before.input },
            { effect: after.effect, input: after.input },
            path,
          );
    if (found !== undefined) return { kind: "divergence", index, path: found };
  }
  const found = difference(expected.result, observed.result, "result");
  return found === undefined
    ? { kind: "match" }
    : { kind: "divergence", index: length, path: found };
};
