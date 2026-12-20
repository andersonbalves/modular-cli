"use client";

import Link from "next/link";
import { useState } from "react";
import { PlayableGif } from "./playable-gif";
import { filterCatalog } from "./catalog-filter";

export type CatalogItem = Readonly<{
  name: string;
  group: string;
  description: string;
  href: string;
  src: string;
  keys: string;
  width: number;
  height: number;
}>;

export function ComponentCatalogView({ items }: { items: CatalogItem[] }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("Todos");
  const [open, setOpen] = useState<string[]>([]);
  const filtered = filterCatalog(items, group, query);
  return (
    <div className="component-catalog not-prose">
      <label htmlFor="component-search">Buscar componente</label>
      <input
        id="component-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Nome ou finalidade"
      />
      <div className="catalog-filters" role="group" aria-label="Filtrar por categoria">
        {["Todos", ...new Set(items.map((item) => item.group))].map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={group === label}
            onClick={() => setGroup(label)}
          >
            {label}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        {filtered.length} {filtered.length === 1 ? "componente" : "componentes"}
      </p>
      <div className="catalog-grid">
        {filtered.map((item) => (
          <article key={item.name} className="catalog-item">
            <h3>
              <Link href={item.href}>{item.name}</Link>
            </h3>
            <p>{item.description}</p>
            <button
              type="button"
              aria-expanded={open.includes(item.name)}
              onClick={() =>
                setOpen((current) =>
                  current.includes(item.name)
                    ? current.filter((name) => name !== item.name)
                    : [...current, item.name],
                )
              }
            >
              {open.includes(item.name) ? "Ocultar demonstração" : "Ver demonstração"}
            </button>
            {open.includes(item.name) && (
              <PlayableGif
                src={item.src}
                component={item.name}
                keys={item.keys}
                width={item.width}
                height={item.height}
              />
            )}
          </article>
        ))}
      </div>
      {filtered.length === 0 && (
        <p>Nenhum componente encontrado. Tente outro termo ou categoria.</p>
      )}
    </div>
  );
}
