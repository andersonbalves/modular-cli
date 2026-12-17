import { describe, expect, test } from "vitest";
import { hostQueryOf } from "./host-query.js";

describe("REQ-DIAG-01 host query routing", () => {
  test.each([
    [["self", "doctor"], { kind: "doctor" }],
    [["self", "commands"], { kind: "commands" }],
    [["self", "describe", "self", "update"], { kind: "describe", path: ["self", "update"] }],
  ])("REQ-DIAG-02 %j is answered before the boot", (rest, query) => {
    expect(hostQueryOf(rest)).toEqual({ kind: "query", query });
  });

  test.each([
    [["self"]],
    [["self", "status"]],
    [["doctor"]],
    [["doctor", "self"]],
    [["self", "doctor", "--help"]],
    [["self", "describe", "-h"]],
    [["help", "self", "doctor"]],
  ])("REQ-DIAG-02 %j goes through the ordinary program", (rest) => {
    expect(hostQueryOf(rest)).toEqual({ kind: "other" });
  });

  test.each([
    [["self", "doctor", "extra"]],
    [["self", "commands", "--all"]],
    [["self", "describe"]],
    [["self", "describe", "--all"]],
  ])("REQ-DIAG-02 %j is a usage error", (rest) => {
    expect(hostQueryOf(rest).kind).toBe("usage-error");
  });
});
