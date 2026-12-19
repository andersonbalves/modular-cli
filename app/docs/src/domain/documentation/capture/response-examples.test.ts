import { describe, expect, it } from "vitest";
import { responseExamples } from "./response-examples";

describe("REQ-DOC-10 responseExamples", () => {
  const examples = responseExamples();
  it("has one example per block kind, in kebab case", () => {
    expect(examples["blocks-key-value"]).toEqual({
      command: "modular-cli showcase blocks --kind keyValue",
      mode: "static",
    });
    expect(
      Object.keys(examples).filter(
        (id) => id.startsWith("blocks-") && !id.includes("json") && id !== "blocks-invalid",
      ),
    ).toHaveLength(8);
  });
  it("shows a failure on stderr, and its JSON form on stdout, with the exit code", () => {
    expect(examples["errors-not-found"]).toMatchObject({ stream: "stderr", exitCode: 4 });
    expect(examples["errors-not-found-json"]).toEqual({
      command: "modular-cli showcase errors --category not-found --json",
      mode: "static",
      exitCode: 4,
    });
  });
  it("shows one handler succeeding and failing, with the failure on stderr", () => {
    expect(examples["blocks-status-json"]).toMatchObject({
      command: expect.stringContaining("--json"),
    });
    expect(examples["blocks-invalid"]).toMatchObject({ stream: "stderr", exitCode: 2 });
    expect(examples["blocks-invalid-json"]).toMatchObject({ exitCode: 2 });
  });
  it("has no example for CANCELLED, which the Host produces", () => {
    expect(Object.keys(examples).some((id) => id.includes("cancelled"))).toBe(false);
  });
});
