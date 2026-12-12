/** Plan generation numbers and cleanup from a snapshot taken under the addons lock. */
export const planGeneration = (active: number | undefined, entries: readonly string[]) => {
  const committed = entries
    .filter((name) => /^(0|[1-9]\d*)$/.test(name))
    .map(Number)
    .filter(Number.isSafeInteger);
  const next = Math.max(active ?? 0, ...committed, 0) + 1;
  return {
    next,
    temporary: `${next}.tmp`,
    cleanup: entries.filter(
      (name) =>
        name.endsWith(".tmp") ||
        (/^(0|[1-9]\d*)$/.test(name) &&
          committed.includes(Number(name)) &&
          name !== String(active)),
    ),
  };
};
