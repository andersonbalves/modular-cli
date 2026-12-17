"use client";
import { useState } from "react";

export function CopyCommand({ command }: { command: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus("Comando copiado");
    } catch {
      setStatus("Não foi possível copiar o comando");
    }
  }
  return (
    <>
      <button type="button" onClick={() => void copy()}>
        Copiar comando
      </button>
      <span role="status">{status}</span>
    </>
  );
}
