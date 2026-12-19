import { describe, expect, it } from "vitest";
import { checkMediaCompleteness } from "./media-check";

const components = ["Stack", "SelectList"];

describe("checkMediaCompleteness", () => {
  it("accepts one GIF per component and nothing else", () => {
    expect(checkMediaCompleteness(components, ["stack.gif", "select-list.gif"]).isOk()).toBe(true);
  });

  it("names every component that has no GIF, with the task that makes it", () => {
    const error = checkMediaCompleteness(components, ["stack.gif"])._unsafeUnwrapErr();
    expect(error).toContain("select-list.gif");
    expect(error).toContain("task docs:gifs");
  });

  it("names every GIF that no catalog component owns", () => {
    const error = checkMediaCompleteness(components, [
      "stack.gif",
      "select-list.gif",
      "old-thing.gif",
    ])._unsafeUnwrapErr();
    expect(error).toContain("old-thing.gif");
    expect(error).toContain("sem componente");
  });

  it("ignores files that are not GIFs", () => {
    expect(
      checkMediaCompleteness(components, ["stack.gif", "select-list.gif", ".gitkeep"]).isOk(),
    ).toBe(true);
  });

  it("accepts an empty catalog with no GIFs", () => {
    expect(checkMediaCompleteness([], []).isOk()).toBe(true);
  });
});
