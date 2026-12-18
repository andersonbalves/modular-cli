import { describe, expect, test } from "vitest";
import { checkCompleteness, type CompletenessInput } from "./completeness.js";

const base: CompletenessInput = {
  exports: ["A", "B", "C"],
  blockKinds: ["x"],
  uiMethods: ["m"],
  shownComponents: ["A"],
  shownBlockKinds: ["x"],
  shownUiMethods: ["m"],
  foundation: ["B"],
  excluded: { C: "host only" },
};

describe("checkCompleteness", () => {
  test("REQ-SHOW-03 a fully classified input has no findings", () => {
    expect(checkCompleteness(base)).toEqual([]);
  });

  test("REQ-SHOW-03 an export in two lists is reported", () => {
    const findings = checkCompleteness({ ...base, foundation: ["A", "B"] });
    expect(findings.map(({ code, name }) => `${code}:${name}`)).toEqual(["AMBIGUOUS_EXPORT:A"]);
  });

  test("REQ-SHOW-03 a shown component that is not exported is stale", () => {
    const findings = checkCompleteness({ ...base, shownComponents: ["A", "Z"] });
    expect(findings.map(({ code, name }) => `${code}:${name}`)).toEqual(["STALE_ENTRY:Z"]);
  });

  test("REQ-SHOW-03 an excluded entry needs a reason", () => {
    const findings = checkCompleteness({ ...base, excluded: { C: "" } });
    expect(findings.map(({ code, name }) => `${code}:${name}`)).toEqual(["MISSING_REASON:C"]);
  });
});
