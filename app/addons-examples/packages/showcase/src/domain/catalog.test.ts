import { describe, expect, test } from "vitest";
import { CATALOG, COMPONENT_ENTRIES, entriesOfKind, findEntry } from "./catalog.js";

describe("catalog", () => {
  test("REQ-SHOW-03 every id is unique", () => {
    const ids = CATALOG.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("REQ-SHOW-03 every entry has a title, a summary and where to see it", () => {
    for (const entry of CATALOG) {
      expect(entry.title, entry.id).not.toBe("");
      expect(entry.summary, entry.id).not.toBe("");
      expect(entry.where, entry.id).toMatch(/^showcase /);
    }
  });

  test("REQ-SHOW-03 the three kinds are all present", () => {
    for (const kind of ["component", "block", "ui"] as const) {
      expect(entriesOfKind(kind).length, kind).toBeGreaterThan(0);
    }
  });

  test("REQ-SHOW-04 components are listed by the gallery and come first", () => {
    expect(COMPONENT_ENTRIES.every(({ kind }) => kind === "component")).toBe(true);
    expect(CATALOG.slice(0, COMPONENT_ENTRIES.length)).toEqual(COMPONENT_ENTRIES);
  });

  test("REQ-SHOW-10 each component is seen with showcase demo <Name>", () => {
    for (const { id, where } of COMPONENT_ENTRIES) expect(where).toBe(`showcase demo ${id}`);
  });

  test("findEntry returns the entry or undefined", () => {
    expect(findEntry("DataTable")?.title).toBe("DataTable");
    expect(findEntry("nope")).toBeUndefined();
  });
});
