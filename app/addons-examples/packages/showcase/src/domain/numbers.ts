/** An integer option clamped to `[min, max]`; anything else becomes `fallback`. */
export const intOption = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.trunc(value)))
    : fallback;
