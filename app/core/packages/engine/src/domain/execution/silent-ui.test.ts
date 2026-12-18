import { describe, expect, test } from "vitest";
import { silentUi } from "./silent-ui.js";

describe("REQ-PRES-09 silentUi", () => {
  test("every call is accepted and returns nothing", () => {
    const spinner = silentUi.spinner("trabalhando");
    const progress = silentUi.progress({ total: 3, label: "passos" });
    expect(
      [
        spinner.update("x"),
        spinner.succeed("ok"),
        spinner.fail("não"),
        spinner.stop(),
        progress.advance(),
        progress.set(1, "um"),
        progress.done(),
        progress.fail(),
      ].every((value) => value === undefined),
    ).toBe(true);
  });
});
