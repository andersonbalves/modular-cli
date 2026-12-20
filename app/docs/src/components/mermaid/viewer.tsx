"use client";

import DOMPurify from "dompurify";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";

function currentTheme(): boolean {
  // next-themes, used by the Fumadocs provider, marks the dark theme with a class on <html>.
  return document.documentElement.classList.contains("dark");
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Viewer({ chart }: { chart: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const panel = useRef<HTMLDivElement>(null);
  const controls = useRef<ReactZoomPanPinchRef>(null);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const update = () => setDark(currentTheme());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    setSvg("");
    setError("");
    void import("mermaid")
      .then(async ({ default: mermaid }) => {
        if (!alive) return;
        const tokens = getComputedStyle(document.documentElement);
        const color = (token: string) => tokens.getPropertyValue(token).trim();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          themeVariables: {
            darkMode: dark,
            fontFamily: color("--font-sans"),
            background: color("--term-bg"),
            primaryColor: color("--term-chrome"),
            primaryTextColor: color("--term-text"),
            primaryBorderColor: color("--docs-core"),
            lineColor: color("--term-text"),
            clusterBkg: color("--term-bg"),
            clusterBorder: color("--term-border"),
            edgeLabelBackground: color("--term-bg"),
          },
          themeCSS: ".node rect { rx: 8px; ry: 8px; }",
          // Root-level since Mermaid 11.12.3; the flowchart option is ignored. HTML labels would
          // become foreignObject, which the sanitizer removes along with the label text.
          htmlLabels: false,
        });
        const rendered = await mermaid.render(`diagram${id}`, chart);
        const safe = DOMPurify.sanitize(rendered.svg, {
          USE_PROFILES: { svg: true, svgFilters: true },
          FORBID_TAGS: ["a", "foreignObject", "script"],
          FORBID_ATTR: ["href", "xlink:href"],
        });
        if (alive) setSvg(safe);
      })
      .catch(() => {
        if (alive) setError("Não foi possível renderizar este diagrama. Consulte o código abaixo.");
      });
    return () => {
      alive = false;
    };
  }, [chart, id, dark]);
  async function downloadPng() {
    // Mermaid emits width="100%" without a height, so the browser would rasterize the SVG at its
    // default 300×150 box; size it from the viewBox instead.
    const graphic = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    const [, , width = 0, height = 0] = (graphic.getAttribute("viewBox") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const scale = 2;
    graphic.setAttribute("width", String(width));
    graphic.setAttribute("height", String(height));
    graphic.removeAttribute("style");
    const sized = new XMLSerializer().serializeToString(graphic);
    const image = new Image();
    const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml;charset=utf-8" }));
    try {
      if (!(width > 0 && height > 0)) throw new Error("diagram without dimensions");
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas unavailable");
      const background = panel.current ? getComputedStyle(panel.current).backgroundColor : "";
      context.fillStyle =
        background && background !== "rgba(0, 0, 0, 0)"
          ? background
          : getComputedStyle(document.body).backgroundColor;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG conversion failed");
      save(blob, "diagrama.png");
    } catch {
      setError("Não foi possível exportar o diagrama em PNG.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // The SVG fits the viewport at scale 1. Discard stale pan/zoom offsets when
  // the panel changes size, including fullscreen and sidebar transitions.
  function fit() {
    void controls.current?.resetTransform(0);
  }
  useLayoutEffect(() => {
    const viewport = panel.current?.querySelector<HTMLElement>(".diagram-viewport");
    if (!svg || !viewport) return;
    const box = viewport.querySelector("svg")?.viewBox.baseVal;
    if (box && box.width > 0 && box.height > 0)
      viewport.style.aspectRatio = `${box.width} / ${box.height}`;
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [svg]);

  async function fullscreen() {
    try {
      if (document.fullscreenElement === panel.current) await document.exitFullscreen();
      else await panel.current?.requestFullscreen();
    } catch {
      setError("Não foi possível alterar a tela cheia.");
    }
  }
  function pan(dx: number, dy: number) {
    const instance = controls.current;
    if (instance)
      void instance.setTransform(
        instance.state.positionX + dx,
        instance.state.positionY + dy,
        instance.state.scale,
      );
  }
  return (
    <div ref={panel} className="diagram-panel not-prose">
      <div className="diagram-controls" aria-label="Controles do diagrama">
        <button type="button" onClick={() => void controls.current?.zoomIn()}>
          Ampliar
        </button>
        <button type="button" onClick={() => void controls.current?.zoomOut()}>
          Reduzir
        </button>
        <button type="button" onClick={fit}>
          Ajustar
        </button>
        <button type="button" onClick={() => void controls.current?.resetTransform()}>
          Redefinir
        </button>
        <button type="button" onClick={() => void fullscreen()}>
          Tela cheia
        </button>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard
              .writeText(chart)
              .catch(() => setError("Não foi possível copiar o código."))
          }
        >
          Copiar código
        </button>
        <button
          type="button"
          disabled={!svg}
          onClick={() =>
            save(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), "diagrama.svg")
          }
        >
          Baixar SVG
        </button>
        <button type="button" disabled={!svg} onClick={() => void downloadPng()}>
          Baixar PNG
        </button>
      </div>
      {error && (
        <p role="alert" className="diagram-hint">
          {error}
        </p>
      )}
      <p className="diagram-hint">
        Arraste ou use as setas para mover; use os botões para ampliar. A rolagem da página
        permanece disponível.
      </p>
      {svg && (
        <TransformWrapper
          ref={controls}
          initialScale={1}
          minScale={0.1}
          maxScale={32}
          centerZoomedOut
          wheel={{ disabled: true }}
          doubleClick={{ disabled: true }}
        >
          <TransformComponent wrapperClass="diagram-viewport" contentClass="diagram-content">
            <div
              tabIndex={0}
              role="img"
              aria-label="Diagrama interativo; use as setas para mover"
              onKeyDown={(event) => {
                const offsets: Record<string, [number, number]> = {
                  ArrowLeft: [40, 0],
                  ArrowRight: [-40, 0],
                  ArrowUp: [0, 40],
                  ArrowDown: [0, -40],
                };
                const offset = offsets[event.key];
                if (offset) {
                  event.preventDefault();
                  pan(...offset);
                }
              }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </TransformComponent>
        </TransformWrapper>
      )}
    </div>
  );
}
