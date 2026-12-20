"use client";
import { useState } from "react";
import { TerminalBar } from "../terminal/terminal-bar";

type Props = Readonly<{
  src: string;
  component: string;
  keys: string;
  width: number;
  height: number;
}>;

/**
 * The GIF loops forever. Under `prefers-reduced-motion` the stylesheet hides the image and shows
 * a play control instead, so the choice holds even before the page's scripts run.
 */
export function PlayableGif({ src, component, keys, width, height }: Props) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="component-gif" data-playing={playing}>
      <div className="component-gif-bar">
        <TerminalBar title={component} />
      </div>
      <div className="component-gif-frame" style={{ aspectRatio: `${width} / ${height}` }}>
        <img
          className="component-gif-image"
          src={src}
          alt={`Demonstração animada de ${component} no terminal. Teclas: ${keys}`}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
        />
        <button type="button" className="component-gif-play" onClick={() => setPlaying(true)}>
          Reproduzir animação
        </button>
      </div>
      <figcaption>Teclas: {keys}</figcaption>
    </figure>
  );
}
