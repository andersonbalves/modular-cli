import { describe, expect, test } from "vitest";
import { testPolicy } from "../policy/policy-fixtures.js";
import { checkPostStagingPolicy, checkPreNpmPolicy } from "./policy-gate.js";

const official = { kind: "registry", name: "@acme/skills", selector: "*" } as const;
const community = { kind: "registry", name: "@community/demo", selector: "*" } as const;
const tarball = { kind: "tarball", path: "demo.tgz" } as const;
const noCommunity = { ...testPolicy, allowCommunityAddons: false };

describe("REQ-INST-02 policy gates", () => {
  test("a disabled installation refuses every spec", () => {
    const policy = { ...testPolicy, allowAddonInstall: false };
    expect(checkPreNpmPolicy(policy, official)._unsafeUnwrapErr().code).toBe(
      "ADDON_INSTALL_DISABLED",
    );
  });

  test("without community addons only catalog packages reach npm", () => {
    expect(checkPreNpmPolicy(noCommunity, official).isOk()).toBe(true);
    for (const spec of [community, tarball]) {
      expect(checkPreNpmPolicy(noCommunity, spec)._unsafeUnwrapErr().code).toBe(
        "COMMUNITY_ADDONS_DISABLED",
      );
    }
    expect(checkPreNpmPolicy(testPolicy, community).isOk()).toBe(true);
  });

  test("trust computed after staging is checked again", () => {
    expect(checkPostStagingPolicy(noCommunity, "community")._unsafeUnwrapErr().code).toBe(
      "COMMUNITY_ADDONS_DISABLED",
    );
    expect(checkPostStagingPolicy(noCommunity, "official").isOk()).toBe(true);
    expect(checkPostStagingPolicy(testPolicy, "community").isOk()).toBe(true);
  });
});
