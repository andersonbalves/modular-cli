import { describe, expect, test } from "vitest";
import { API_VERSION, SUPPORTED_API_VERSIONS, isSupportedApiVersion } from "./api-version.js";

describe("REQ-ADDON-03 apiVersion", () => {
  test("supports exactly the implemented version", () => {
    expect(SUPPORTED_API_VERSIONS).toEqual([API_VERSION]);
    expect(isSupportedApiVersion(API_VERSION)).toBe(true);
  });

  test.each([0, 2, "1", undefined, null])("rejects %o", (value) => {
    expect(isSupportedApiVersion(value)).toBe(false);
  });
});
