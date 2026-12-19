// REQ-GIF-06: the Showcase and TUI components READMEs embed the gallery overview with a relative path.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repository = resolve(import.meta.dirname, "../../../../../..");
const readmes = [
  "app/addons-examples/packages/showcase/README.md",
  "app/api/packages/tui-components/README.md",
];

describe("gallery overview in the READMEs", () => {
  it.each(readmes)("%s embeds docs/media/gallery.gif, which exists", (readme) => {
    const text = readFileSync(resolve(repository, readme), "utf8");
    const image = /!\[([^\]]+)\]\(([^)]*gallery\.gif)\)/.exec(text);
    expect(image, "an image with alt text").not.toBeNull();
    expect(image![2]!.startsWith("http")).toBe(false);
    expect(existsSync(resolve(repository, dirname(readme), image![2]!))).toBe(true);
  });
});
