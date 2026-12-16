import { expect, test } from "vitest";
import { incompatibleAddons } from "./addon-compatibility.js";

test("REQ-UPD-05 names only addons whose declared SDK range excludes the host", () => {
  expect(
    incompatibleAddons(
      [
        { name: "@a/compatible", sdkRange: "^1.0.0" },
        { name: "@a/outdated", sdkRange: "^0.1.0" },
        { name: "@a/unknown" },
      ],
      "1.2.0",
    ),
  ).toEqual(["@a/outdated"]);
});
