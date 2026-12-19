import type { ResultAsync } from "neverthrow";
import { describe, expectTypeOf, test } from "vitest";
import type { CliError } from "../errors/cli-error.js";
import type { GrantedPermissions, TrustTier } from "../manifest/permissions.js";
import type { AddonContext } from "./addon-context.js";
import type { AuthPort, AuthSession } from "./auth-port.js";
import type { PublicCliSettings } from "./config-port.js";
import type { SpanHandle, TelemetryPort } from "./telemetry-port.js";

describe("REQ-PORT-01..09 contracts (type level)", () => {
  test("AddonContext exposes exactly the listed members", () => {
    expectTypeOf<keyof AddonContext>().toEqualTypeOf<
      | "addonId"
      | "trustTier"
      | "permissions"
      | "config"
      | "logger"
      | "telemetry"
      | "auth"
      | "process"
    >();
    expectTypeOf<AddonContext["trustTier"]>().toEqualTypeOf<TrustTier>();
    expectTypeOf<AddonContext["permissions"]>().toEqualTypeOf<GrantedPermissions>();
    expectTypeOf<TrustTier>().toEqualTypeOf<"builtin" | "official" | "community">();
  });

  test("AuthSession has only userId, userName and scopes", () => {
    expectTypeOf<keyof AuthSession>().toEqualTypeOf<"userId" | "userName" | "scopes">();
  });

  test("PublicCliSettings has only theme and telemetryEnabled", () => {
    expectTypeOf<keyof PublicCliSettings>().toEqualTypeOf<"theme" | "telemetryEnabled">();
  });

  test("span returns fn's ResultAsync type unchanged", () => {
    type Span = TelemetryPort["span"];
    expectTypeOf<ReturnType<Span>>().toExtend<ResultAsync<unknown, CliError>>();
    const check = (span: Span): void => {
      const result = span(
        "x",
        (_handle: SpanHandle) => null as unknown as ResultAsync<42, CliError>,
      );
      expectTypeOf(result).toEqualTypeOf<ResultAsync<42, CliError>>();
    };
    expectTypeOf(check).toBeFunction();
  });

  test("auth methods resolve to ResultAsync of CliError and fetch yields a Response", () => {
    expectTypeOf<ReturnType<AuthPort["getSession"]>>().toEqualTypeOf<
      ResultAsync<AuthSession | null, CliError>
    >();
    expectTypeOf<ReturnType<AuthPort["fetch"]>>().toEqualTypeOf<ResultAsync<Response, CliError>>();
  });
});
