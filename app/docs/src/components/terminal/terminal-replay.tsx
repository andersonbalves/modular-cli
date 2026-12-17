"use client";
import { useEffect, useRef, useState } from "react";
import type { Player } from "asciinema-player";

export function Replay({ cast }: { cast: string }) {
  const root = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(
    () => () => {
      player.current?.dispose();
      player.current = null;
    },
    [],
  );
  async function start() {
    if (!root.current || loading) return;
    setLoading(true);
    setError("");
    try {
      const library = await import("asciinema-player");
      if (!root.current) return;
      player.current = library.create({ data: cast, parser: "asciicast" }, root.current, {
        controls: true,
        fit: "width",
        autoPlay: false,
      });
      setMounted(true);
      await player.current.play();
    } catch {
      setError("Não foi possível carregar a gravação. A transcrição está disponível abaixo.");
    } finally {
      setLoading(false);
    }
  }
  async function restart() {
    try {
      await player.current?.seek(0);
      await player.current?.play();
    } catch {
      setError("Não foi possível reiniciar a gravação.");
    }
  }
  return (
    <div>
      <div ref={root} aria-label="Reprodução da sessão de terminal" />
      {!mounted ? (
        <button type="button" disabled={loading} onClick={() => void start()}>
          {loading ? "Carregando…" : "Reproduzir sessão"}
        </button>
      ) : (
        <button type="button" onClick={() => void restart()}>
          Reiniciar sessão
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
