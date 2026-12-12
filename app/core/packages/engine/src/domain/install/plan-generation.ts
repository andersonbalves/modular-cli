const generationNumber = (name: string): number | undefined => {
  if (!/^(0|[1-9]\d*)$/.test(name)) return undefined;
  const number = Number(name);
  return Number.isSafeInteger(number) ? number : undefined;
};

/** Pre-commit may remove abandoned staging only, never committed generations. */
export const planGeneration = (active: number | undefined, entries: readonly string[]) => {
  const committed = entries.flatMap((name) => {
    const value = generationNumber(name);
    return value === undefined ? [] : [value];
  });
  const next = Math.max(active ?? 0, ...committed, 0) + 1;
  return {
    next,
    temporary: `${next}.tmp`,
    cleanup: entries.filter((name) => /^(0|[1-9]\d*)\.tmp$/.test(name)),
  };
};

/** Candidates require an exclusive lease and pointer recheck before removal. */
export const planGenerationCollection = (
  entries: readonly string[],
  active: number,
  previous: number | undefined,
  leased: readonly number[],
): readonly string[] =>
  entries.filter((name) => {
    const number = generationNumber(name);
    return (
      number !== undefined && number !== active && number !== previous && !leased.includes(number)
    );
  });
