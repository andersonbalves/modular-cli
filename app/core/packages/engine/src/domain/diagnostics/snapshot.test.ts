import { describe, expect, test } from "vitest";
import { assessHome } from "./snapshot.js";
import { snapshotOf } from "./snapshot-fixtures.js";

describe("REQ-DIAG-01 home assessment", () => {
  test("reads the installed addons, state and cache of a healthy home", () => {
    const home = assessHome(snapshotOf());
    expect(home.addons).toMatchObject({ kind: "read", installed: [{ packageName: "alpha" }] });
    expect(home.cache.kind).toBe("ok");
    expect(Object.keys(home.state.entries)).toEqual(["alpha"]);
  });

  test.each([
    [{ pointer: undefined }, "none"],
    [{ pointer: "x" }, "invalid-pointer"],
    [{ packageJson: "{" }, "unreadable"],
    [{ lockfile: undefined }, "unreadable"],
  ])("files %o give an addon home of kind %s", (files, kind) => {
    expect(assessHome(snapshotOf(undefined, files)).addons.kind).toBe(kind);
  });
});
