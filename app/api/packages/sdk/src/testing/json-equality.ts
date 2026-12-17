/** Whether `parsed`, read back from JSON, says exactly what the logical value said. */
export const sameJson = (logical: unknown, parsed: unknown): boolean => {
  if (logical === parsed) return true;
  if (typeof logical !== "object" || logical === null) return false;
  if (typeof parsed !== "object" || parsed === null) return false;
  if (Array.isArray(logical)) {
    return (
      Array.isArray(parsed) &&
      logical.length === parsed.length &&
      logical.every((item, index) => sameJson(item, parsed[index]))
    );
  }
  if (Array.isArray(parsed) || !isPlainObject(logical)) return false;
  const keys = Object.keys(logical);
  return (
    keys.length === Object.keys(parsed).length &&
    keys.every(
      (key) =>
        Object.hasOwn(parsed, key) &&
        sameJson(logical[key], (parsed as Readonly<Record<string, unknown>>)[key]),
    )
  );
};

/** A literal object, from this realm or another; class instances (`Date`, `Map`) are not. */
const isPlainObject = (value: object): value is Readonly<Record<string, unknown>> => {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
};
