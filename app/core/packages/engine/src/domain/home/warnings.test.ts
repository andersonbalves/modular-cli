import { describe, expect, test } from "vitest";
import { warning } from "./warnings.js";

describe("host warnings", () => {
  test("pairs a stable code with its message", () => {
    expect(warning("CODE", "mensagem")).toEqual({ code: "CODE", message: "mensagem" });
  });
});
