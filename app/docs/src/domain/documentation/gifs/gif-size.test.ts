import { describe, expect, it } from "vitest";
import { checkUniformLandscape, gifFileName, readGifSize } from "./gif-size";

const gif = (width: number, height: number) =>
  Uint8Array.from([
    ...Buffer.from("GIF89a"),
    width & 255,
    width >> 8,
    height & 255,
    height >> 8,
    0,
    0,
    0,
  ]);

describe("readGifSize", () => {
  it("reads the logical screen size from the header", () => {
    expect(readGifSize(gif(800, 520))._unsafeUnwrap()).toEqual({ width: 800, height: 520 });
  });

  it("rejects bytes that are not a GIF", () => {
    for (const bytes of [new Uint8Array(), Buffer.from("PNG....."), Buffer.from("GIF89")])
      expect(readGifSize(bytes).isErr()).toBe(true);
  });
});

describe("checkUniformLandscape", () => {
  const sizes = (...list: [string, number, number][]) =>
    new Map(list.map(([name, width, height]) => [name, { width, height }]));

  it("accepts GIFs that share one landscape size", () => {
    expect(checkUniformLandscape(sizes(["a.gif", 800, 520], ["b.gif", 800, 520])).isOk()).toBe(
      true,
    );
  });

  it("names every GIF whose size differs from the first", () => {
    const error = checkUniformLandscape(
      sizes(["a.gif", 800, 520], ["b.gif", 640, 520], ["c.gif", 800, 520]),
    )._unsafeUnwrapErr();
    expect(error).toContain("b.gif");
    expect(error).not.toContain("c.gif");
  });

  it("rejects a portrait or square size", () => {
    for (const [width, height] of [
      [500, 800],
      [600, 600],
    ] as const)
      expect(checkUniformLandscape(sizes(["a.gif", width, height])).isErr()).toBe(true);
  });
});

describe("gifFileName", () => {
  it("is the kebab-case component name", () => {
    expect(gifFileName("SelectList")).toBe("select-list.gif");
    expect(gifFileName("KeyHintBar")).toBe("key-hint-bar.gif");
    expect(gifFileName("Text")).toBe("text.gif");
  });
});
