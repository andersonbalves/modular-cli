"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopySource({ href }: { href: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  async function copy() {
    try {
      const response = await fetch(href);
      if (!response.ok) throw new Error("Fonte indisponível");
      await navigator.clipboard.writeText(await response.text());
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }
  return (
    <div className="source-actions">
      <a href={href}>Ver fonte MDX</a>
      <button type="button" onClick={copy}>
        {status === "copied" ? (
          <Check size={15} aria-hidden="true" />
        ) : (
          <Copy size={15} aria-hidden="true" />
        )}{" "}
        Copiar fonte
      </button>
      <span role="status">
        {status === "copied"
          ? "Fonte copiada"
          : status === "error"
            ? "Não foi possível copiar. Abra a fonte para copiá-la."
            : ""}
      </span>
    </div>
  );
}
