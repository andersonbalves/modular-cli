import { describe, expect, test } from "vitest";
import { ERROR_CATEGORIES, EXIT_CODES, EXIT_SUCCESS } from "./categories.js";

describe("REQ-ERR-02 error categories", () => {
  test("lists the seven categories with their exit codes", () => {
    expect(EXIT_CODES).toEqual({
      INTERNAL: 1,
      VALIDATION: 2,
      AUTH: 3,
      NOT_FOUND: 4,
      CONFLICT: 5,
      NETWORK: 6,
      CANCELLED: 130,
    });
    expect(ERROR_CATEGORIES).toEqual(Object.keys(EXIT_CODES));
    expect(EXIT_SUCCESS).toBe(0);
  });
});
