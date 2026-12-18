import { describe, expect, test, vi } from "vitest";
import { createManifestImporter } from "./manifest-importer.js";

const fs = vi.hoisted(() => ({ readFile: vi.fn() }));
vi.mock("node:fs/promises", () => fs);

describe("REQ-DISC manifest importer", () => {
  test("imports the default export of a release package", async () => {
    const importRelease = vi.fn(async () => ({ default: { id: "a" } }));
    const importer = createManifestImporter({ importRelease });
    const result = await importer.importManifest({ packageName: "p" });
    expect(result._unsafeUnwrap()).toEqual({ id: "a" });
    expect(importRelease).toHaveBeenCalledWith("p");
  });

  test("turns any failure into ADDON_LOAD_FAILED naming the package", async () => {
    fs.readFile.mockRejectedValue(new Error("x"));
    const result = await createManifestImporter().importManifest({
      packageName: "p",
      directory: "/d",
    });
    expect(result._unsafeUnwrapErr()).toMatchObject({
      code: "ADDON_LOAD_FAILED",
      details: { package: "p" },
    });
  });
});
