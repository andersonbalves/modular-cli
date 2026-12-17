import { describe, expect, test } from "vitest";
import { BUILTIN_SKILLS, findSkill } from "./skills.js";

describe("skills catalog", () => {
  test("finds a skill by its id", () => {
    expect(findSkill("fcis-review")).toBe(BUILTIN_SKILLS[0]);
    expect(findSkill("nope")).toBeUndefined();
  });
});
