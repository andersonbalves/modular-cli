export type CatalogSummary = Readonly<{ name: string; group: string; description: string }>;

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();

export function filterCatalog<T extends CatalogSummary>(
  items: readonly T[],
  group: string,
  query: string,
): T[] {
  const term = normalize(query);
  return items.filter(
    (item) =>
      (group === "Todos" || item.group === group) &&
      normalize(`${item.name} ${item.description}`).includes(term),
  );
}
