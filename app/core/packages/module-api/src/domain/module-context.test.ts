import type { AddonContext, CliError, Result, ResultAsync } from "@modular-cli/sdk";
import { describe, expectTypeOf, test } from "vitest";
import type { AddonAdminPort } from "./addon-admin-port.js";
import type { HeadlessContext } from "@modular-cli/sdk";
import type { ModuleContext, ModuleHeadlessContext } from "./module-context.js";
import type { PolicyView } from "./policy-view.js";
import type { ScaffoldPort } from "./scaffold-port.js";
import type { SettingsAdminPort } from "./settings-admin-port.js";

describe("REQ-MOD-01..05 contracts (type level)", () => {
  test("ModuleContext extends AddonContext with moduleId and the admin ports", () => {
    expectTypeOf<ModuleContext>().toExtend<AddonContext>();
    expectTypeOf<Exclude<keyof ModuleContext, keyof AddonContext>>().toEqualTypeOf<
      | "moduleId"
      | "hostSdkVersion"
      | "addons"
      | "settings"
      | "policy"
      | "scaffold"
      | "session"
      | "installation"
      | "queries"
    >();
    expectTypeOf<ModuleContext["addons"]>().toEqualTypeOf<AddonAdminPort>();
    expectTypeOf<ModuleContext["settings"]>().toEqualTypeOf<SettingsAdminPort>();
    expectTypeOf<ModuleContext["policy"]>().toEqualTypeOf<PolicyView>();
    expectTypeOf<ModuleContext["scaffold"]>().toEqualTypeOf<ScaffoldPort>();
  });

  test("the addon context has no admin members", () => {
    expectTypeOf<keyof AddonContext>().not.toEqualTypeOf<keyof ModuleContext>();
    expectTypeOf<"addons" | "settings" | "policy" | "scaffold" | "moduleId">().not.toExtend<
      keyof AddonContext
    >();
    expectTypeOf<AddonContext>().not.toExtend<ModuleContext>();
  });

  test("write operations return Result or ResultAsync of CliError", () => {
    type Writes = Pick<
      AddonAdminPort,
      | "prepareInstall"
      | "prepareUpdate"
      | "commit"
      | "abort"
      | "install"
      | "update"
      | "uninstall"
      | "rollback"
      | "setEnabled"
      | "setGrants"
    >;
    for (const name of [
      "prepareInstall",
      "prepareUpdate",
      "commit",
      "abort",
      "install",
      "update",
      "uninstall",
      "rollback",
      "setEnabled",
      "setGrants",
    ] as const) {
      expectTypeOf<ReturnType<Writes[typeof name]>>().toExtend<ResultAsync<unknown, CliError>>();
    }
    expectTypeOf<ReturnType<SettingsAdminPort["setCliSetting"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
    expectTypeOf<ReturnType<SettingsAdminPort["setAddonSetting"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
    expectTypeOf<ReturnType<SettingsAdminPort["resetCliSettings"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
    expectTypeOf<ReturnType<ScaffoldPort["writeProject"]>>().toExtend<
      ResultAsync<unknown, CliError>
    >();
  });

  test("reads return a Result of CliError", () => {
    expectTypeOf<ReturnType<AddonAdminPort["list"]>>().toExtend<Result<unknown, CliError>>();
    expectTypeOf<ReturnType<SettingsAdminPort["addonView"]>>().toExtend<
      Result<unknown, CliError>
    >();
  });

  test("ModuleHeadlessContext adds ui to the module context and stays a headless context", () => {
    expectTypeOf<ModuleHeadlessContext>().toExtend<ModuleContext>();
    expectTypeOf<ModuleHeadlessContext>().toExtend<HeadlessContext>();
    expectTypeOf<ModuleContext>().not.toHaveProperty("ui");
  });
});
