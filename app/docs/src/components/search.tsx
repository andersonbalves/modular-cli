"use client";

import { useStaticSearch } from "fumadocs-core/search/client";
import Link from "next/link";

export function Search({ basePath }: { basePath: string }) {
  const { search, onSearchChange, data, error, isLoading } = useStaticSearch({
    from: `${basePath}/api/search`,
  });
  const results = data?.items.filter((item) => item.type !== "table") ?? [];
  return (
    <div className="search">
      <label htmlFor="search">Pesquisar na documentação</label>
      <input
        id="search"
        type="search"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder="Buscar..."
      />
      {isLoading && <p role="status">Pesquisando...</p>}
      {error && <p role="alert">Não foi possível carregar a busca local.</p>}
      {!isLoading && data && results.length === 0 && (
        <p role="status">Nenhum resultado encontrado.</p>
      )}
      {results.length > 0 && (
        <ul>
          {results.map((item) => (
            <li key={item.id}>
              {item.url.startsWith("/generated/") ? (
                <a href={`${basePath}${item.url}`}>{item.content}</a>
              ) : (
                <Link href={item.url}>{item.content}</Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
