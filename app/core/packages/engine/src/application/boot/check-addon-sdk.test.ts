import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { fakeHome } from "../../../test/support/fake-home.js";
import { checkAddonSdkCompatibility } from "./check-addon-sdk.js";

const installed = (name: string) => ({ packageName: name, version: "1", directory: `/d/${name}` });
const peer = (range: string) => JSON.stringify({ peerDependencies: { "@modular-cli/sdk": range } });
const files = {
  [join("/d/old", "package.json")]: peer("^0.1.0"),
  [join("/d/new", "package.json")]: peer("^1.0.0"),
  [join("/d/broken", "package.json")]: "{",
};
const input = {
  installed: ["old", "new", "broken", "absent"].map(installed),
  cliVersion: "2.0.0",
  sdkVersion: "1.2.0",
  markerPath: "/marker",
};

describe("REQ-UPD-05 addon SDK compatibility", () => {
  test("warns about incompatible addons once per CLI version", async () => {
    const { home, files: written } = fakeHome(files);
    const warnings = await checkAddonSdkCompatibility(home, input);
    expect(warnings.map((w) => w.code)).toEqual(["ADDON_SDK_INCOMPATIBLE"]);
    expect(warnings[0]?.message).toContain("old");
    expect(written.get("/marker")).toBe("2.0.0\n");
    expect(await checkAddonSdkCompatibility(home, input)).toEqual([]);
  });
});
