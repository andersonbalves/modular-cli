import type { AddonContext, CliError, Result, ResultAsync } from "@modular-cli/sdk";
import { describe, expectTypeOf, test } from "vitest";
import type { AddonAdminPort } from "./addon-admin-port.js";
import type { ModuleContext } from "./module-context.js";
import type { PolicyView } from "./policy-view.js";
import type { SettingsAdminPort } from "./settings-admin-port.js";

describe("REQ-MOD-01..05 contracts (type level)", () => {
  test("ModuleContext extends AddonContext with moduleId and the admin ports", () => {
    expectTypeOf<ModuleContext>().toExtend<AddonContext>();
    expectTypeOf<Exclude<keyof ModuleContext, keyof AddonContext>>().toEqualTypeOf<
      "moduleId" | "addons" | "settings" | "policy"
    >();
    expectTypeOf<ModuleContext["addons"]>().toEqualTypeOf<AddonAdminPort>();
    expectTypeOf<ModuleContext["settings"]>().toEqualTypeOf<SettingsAdminPort>();
    expectTypeOf<ModuleContext["policy"]>().toEqualTypeOf<PolicyView>();
  });

  test("the addon context has no admin members", () => {
    expectTypeOf<keyof AddonContext>().not.toEqualTypeOf<keyof ModuleContext>();
    expectTypeOf<"addons" | "settings" | "policy" | "moduleId">().not.toExtend<
      keyof AddonContext
    >();
    expectTypeOf<AddonContext>().not.toExtend<ModuleContext>();
  });

  test("write operations return Result or ResultAsync of CliError", () => {
    type Writes = Pick<
      AddonAdminPort,
      "install" | "update" | "uninstall" | "setEnabled" | "setGrants"
    >;
    for (const name of ["install", "update", "uninstall", "setEnabled", "setGrants"] as const) {
      expectTypeOf<ReturnType<Writes[typeof name]>>().toExtend<ResultAsync<unknown, CliError>>();
    }
    expectTypeOf<ReturnType<SettingsAdminPort["setCliSetting"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
    expectTypeOf<ReturnType<SettingsAdminPort["setAddonSetting"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
  });

  test("reads return a Result of CliError", () => {
    expectTypeOf<ReturnType<AddonAdminPort["list"]>>().toExtend<Result<unknown, CliError>>();
    expectTypeOf<ReturnType<SettingsAdminPort["addonView"]>>().toExtend<
      Result<unknown, CliError>
    >();
  });
});
