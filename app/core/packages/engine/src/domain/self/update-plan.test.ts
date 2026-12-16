import { describe, expect, it } from "vitest";
import { planRetention, resolveTarget } from "./update-plan.js";

describe("REQ-UPD-01/06 target resolution", () => {
  const registry = {
    versions: ["0.1.0", "0.2.0", "0.3.0-dev.1"],
    tags: { latest: "0.2.0", dev: "0.3.0-dev.1" },
  };
  it("uses latest by default and resolves a named channel", () => {
    expect(resolveTarget(registry, {}, "0.1.0")._unsafeUnwrap()).toEqual({
      version: "0.2.0",
      upToDate: false,
    });
    expect(resolveTarget(registry, { channel: "dev" }, "0.1.0")._unsafeUnwrap().version).toBe(
      "0.3.0-dev.1",
    );
  });
  it("selects an explicit published version and reports no-op", () => {
    expect(resolveTarget(registry, { version: "0.1.0" }, "0.1.0")._unsafeUnwrap()).toEqual({
      version: "0.1.0",
      upToDate: true,
    });
  });
  it("returns VERSION_NOT_FOUND for absent versions or tags", () => {
    expect(resolveTarget(registry, { version: "9.9.9" }, "0.1.0")._unsafeUnwrapErr().code).toBe(
      "VERSION_NOT_FOUND",
    );
    expect(
      resolveTarget({ ...registry, tags: {} }, { channel: "dev" }, "0.1.0")._unsafeUnwrapErr().code,
    ).toBe("VERSION_NOT_FOUND");
  });
});

describe("REQ-UPD-04 retention plan", () => {
  it("keeps active, previous and in-use versions and their runtimes", () => {
    const versions = [
      { version: "0.1.0", nodeVersion: "24" },
      { version: "0.2.0", nodeVersion: "25" },
      { version: "0.3.0", nodeVersion: "26" },
      { version: "0.0.1", nodeVersion: "26" },
    ];
    expect(planRetention(versions, ["24", "25", "26", "23"], "0.3.0", "0.2.0", ["0.1.0"])).toEqual({
      removeVersions: ["0.0.1"],
      removeRuntimes: ["23"],
    });
    expect(planRetention(versions, ["24", "25", "26", "23"], "0.3.0", "0.2.0", [])).toEqual({
      removeVersions: ["0.1.0", "0.0.1"],
      removeRuntimes: ["24", "23"],
    });
  });
});
