import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayableGif } from "./playable-gif";

const html = () =>
  renderToStaticMarkup(
    createElement(PlayableGif, {
      src: "/base/generated/media/components/select-list.gif",
      component: "SelectList",
      keys: "↓ ↓ Enter",
      width: 983,
      height: 560,
    }),
  );

describe("REQ-GIF-05 component demo markup", () => {
  it("describes the demo and the keys pressed in the alternative text", () => {
    const markup = html();
    expect(markup).toContain(
      'alt="Demonstração animada de SelectList no terminal. Teclas: ↓ ↓ Enter"',
    );
    expect(markup).toContain("Teclas: ↓ ↓ Enter");
  });

  it("reserves the height before the GIF loads and loads it lazily", () => {
    const markup = html();
    expect(markup).toContain("aspect-ratio:983 / 560");
    expect(markup).toContain('width="983"');
    expect(markup).toContain('height="560"');
    expect(markup).toContain('loading="lazy"');
  });

  it("renders an explicit play control that the stylesheet shows only under reduced motion", () => {
    expect(html()).toContain("Reproduzir animação");
    const css = readFileSync(new URL("../../app/style.css", import.meta.url), "utf8");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*component-gif-image/);
    expect(css).toMatch(/\.component-gif-image\s*{[^}]*margin:\s*0/);
    expect(css).toMatch(/\.component-gif-play\s*{[^}]*display:\s*none/);
  });
});
