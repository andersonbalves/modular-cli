import { describe, expect, test } from "vitest";
import { decodeSessions, DEFAULT_DEVIN_BASE_URL, normalizeBaseUrl } from "./sessions.js";

describe("devin sessions", () => {
  test("normalizes the configured base URL, defaulting when blank", () => {
    expect(normalizeBaseUrl(" http://x/ ")).toBe("http://x");
    expect(normalizeBaseUrl("  ")).toBe(DEFAULT_DEVIN_BASE_URL);
    expect(normalizeBaseUrl(undefined)).toBe(DEFAULT_DEVIN_BASE_URL);
  });

  test("keeps only well formed sessions, titling them by id", () => {
    expect(
      decodeSessions([
        null,
        { id: "a" },
        { id: "b", status: "s" },
        { id: "c", status: "s", title: "t" },
      ]),
    ).toEqual([
      { id: "b", status: "s", title: "b" },
      { id: "c", status: "s", title: "t" },
    ]);
    expect(decodeSessions({})).toEqual([]);
  });
});
