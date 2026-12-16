"use client";

import { useStaticSearch } from "fumadocs-core/search/client";
import Link from "next/link";

export function Search({ basePath }: { basePath: string }) {
  const { search, onSearchChange, data, isLoading } = useStaticSearch({ from: `${basePath}/api/search` });
  return <div className="search"><label htmlFor="search">Pesquisar na documentação</label><input id="search" type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Buscar..." />{isLoading && <p>Pesquisando...</p>}{Array.isArray(data) && data.length > 0 && <ul>{data.filter((item) => item.type === "page").map((item) => <li key={item.id}><Link href={item.url}>{item.content}</Link></li>)}</ul>}</div>;
}
