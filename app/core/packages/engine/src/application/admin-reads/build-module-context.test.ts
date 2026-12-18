import { ok, okAsync, type AddonContext } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../test/support/fake-home.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import type { BootResult } from "../boot/boot.flow.js";
import { buildModuleContext, type ModuleContextRuntime } from "./build-module-context.js";

const base = { addonId: "addon-manager" } as AddonContext;
const boot = {
  cliVersion: "1.0.0",
  policy: testPolicy,
  paths: { configFile: "/c.yaml" },
  settings: { theme: "dark", telemetryEnabled: true, showFarewell: true },
  addonSections: {},
  secrets: {},
  sources: [],
  installedViews: [],
} as unknown as BootResult;

describe("REQ-MOD-01/05 module context", () => {
  test("keeps the addon context and, without a runtime, offers unavailable ports", async () => {
    const context = buildModuleContext(base, "addon-manager", boot);
    expect(context).toMatchObject({ addonId: "addon-manager", moduleId: "addon-manager" });
    expect(context.hostSdkVersion).toBe("1.0.0");
    for (const result of [
      context.installation.status(),
      context.queries.run({} as never),
      context.scaffold.writeProject("d", []),
    ]) {
      expect((await result)._unsafeUnwrapErr().code).toBe("WRITE_RUNTIME_UNAVAILABLE");
    }
    expect((await context.session.status())._unsafeUnwrapErr().code).toBe("NOT_IMPLEMENTED");
  });

  test("builds the runtime adapters only on first use and only once", async () => {
    const installation = vi.fn(async () => ({
      status: () => okAsync({}),
      rollback: async () => ok({}),
    }));
    const session = vi.fn(async () => ({ status: async () => ok({ active: true }) }));
    const providers = { installation, session, scaffold: {} };
    const context = buildModuleContext(base, "addon-manager", boot, {
      ownerId: "o",
      home: fakeHome().home,
      providers,
      hostSdkVersion: "2.0.0",
    } as unknown as ModuleContextRuntime);
    expect(installation).not.toHaveBeenCalled();
    expect(session).not.toHaveBeenCalled();
    await context.installation.rollback();
    await context.installation.rollback();
    await context.session.status();
    await context.session.status();
    expect(installation).toHaveBeenCalledOnce();
    expect(session).toHaveBeenCalledOnce();
    expect(context.hostSdkVersion).toBe("2.0.0");
  });
});
