"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const Viewer = dynamic(() => import("./viewer"), {
  ssr: false,
  loading: () => <p>Carregando diagrama…</p>,
});

/** Delay the viewer and its dependencies until the diagram approaches the viewport. */
export function Mermaid({ chart }: { chart: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={container} className="diagram-shell">
      {visible ? <Viewer chart={chart} /> : <p>Diagrama disponível abaixo.</p>}
      <details>
        <summary>Código do diagrama</summary>
        <pre>
          <code>{chart}</code>
        </pre>
      </details>
    </div>
  );
}
