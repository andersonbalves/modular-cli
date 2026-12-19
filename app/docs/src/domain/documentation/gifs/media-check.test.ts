import { describe, expect, it } from "vitest";
import { checkNamesMatch, GIF_NAMES, GUIDE_NAMES } from "./media-check";

const components = ["Stack", "SelectList"];

describe("REQ-GIF-05 checkNamesMatch for GIFs", () => {
  it("accepts one GIF per component and nothing else", () => {
    expect(checkNamesMatch(components, ["stack.gif", "select-list.gif"], GIF_NAMES).isOk()).toBe(
      true,
    );
  });

  it("names every component that has no GIF, with the task that makes it", () => {
    const error = checkNamesMatch(components, ["stack.gif"], GIF_NAMES)._unsafeUnwrapErr();
    expect(error).toContain("select-list.gif");
    expect(error).toContain("task docs:gifs");
  });

  it("names every GIF that no catalog component owns", () => {
    const error = checkNamesMatch(
      components,
      ["stack.gif", "select-list.gif", "old-thing.gif"],
      GIF_NAMES,
    )._unsafeUnwrapErr();
    expect(error).toContain("old-thing.gif");
    expect(error).toContain("sem componente");
  });

  it("ignores files with another extension", () => {
    expect(
      checkNamesMatch(components, ["stack.gif", "select-list.gif", ".gitkeep"], GIF_NAMES).isOk(),
    ).toBe(true);
  });

  it("accepts an empty catalog with no files", () => {
    expect(checkNamesMatch([], [], GIF_NAMES).isOk()).toBe(true);
  });
});

describe("REQ-GUIDE-01 checkNamesMatch for guide pages", () => {
  it("accepts one page per component by kebab name, besides the index and meta", () => {
    expect(
      checkNamesMatch(
        components,
        ["index.mdx", "meta.json", "stack.mdx", "select-list.mdx"],
        GUIDE_NAMES,
      ).isOk(),
    ).toBe(true);
  });

  it("names the missing page and the orphan page", () => {
    const error = checkNamesMatch(
      components,
      ["index.mdx", "stack.mdx", "spinner.mdx"],
      GUIDE_NAMES,
    )._unsafeUnwrapErr();
    expect(error).toContain("select-list.mdx");
    expect(error).toContain("spinner.mdx");
    expect(error).toContain("guia");
  });
});
