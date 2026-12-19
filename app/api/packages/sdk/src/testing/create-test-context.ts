import type { GrantedPermissions, TrustTier } from "../domain/manifest/permissions.js";
import type { HeadlessContext } from "../domain/ports/headless-context.js";
import type { AuthSession } from "../domain/ports/auth-port.js";
import type { PublicCliSettings } from "../domain/ports/config-port.js";
import { createAuthFake, type HttpHandler, type RecordedRequest } from "./fakes/auth-fake.js";
import { createCounterClock, type Clock } from "./fakes/clock.js";
import { createConfigFake } from "./fakes/config-fake.js";
import { createLoggerFake, type LogCapture } from "./fakes/logger-fake.js";
import {
  createTelemetryFake,
  type EventCapture,
  type SpanCapture,
} from "./fakes/telemetry-fake.js";
import {
  createProcessFake,
  type ProcessCapture,
  type ProcessHandler,
} from "./fakes/process-fake.js";
import { createUiFake, type UiEvent } from "./fakes/ui-fake.js";

/** What the fake context starts with. Every field has a default. */
export interface TestContextOptions {
  /** Default `test-addon`. */
  readonly addonId?: string;
  /** Default `official`. */
  readonly trustTier?: TrustTier;
  /** Environment the addon may see. Default `{}`. */
  readonly env?: Readonly<Record<string, string>>;
  /** Default `/workspace`. */
  readonly cwd?: string;
  /** Default: every key of `env`, `auth` and every executable (`spawn: ["*"]`) are granted. */
  readonly grantedPermissions?: Partial<GrantedPermissions>;
  /** The signed-in user, or `null` for no session. Default: user `test-user` with no scopes. */
  readonly session?: AuthSession | null;
  /** Scopes of the default session; ignored when `session` is given. */
  readonly scopes?: readonly string[];
  /** Answers every `auth.fetch`. Without it, `auth.fetch` fails with `NETWORK/REQUEST_FAILED`. */
  readonly http?: HttpHandler;
  /**
   * Answers every `process.spawn` the grants allow with a scripted process. Without it, an allowed spawn fails with
   * `NOT_FOUND/EXECUTABLE_NOT_FOUND` and no process starts.
   */
  readonly process?: ProcessHandler;
  /** Overrides of the CLI settings the Addon may read. */
  readonly cliSettings?: Partial<PublicCliSettings>;
  /** The addon's own configuration section. Default `{}`. */
  readonly addonSettings?: unknown;
  /** Timestamp source for span captures. Default: a counter clock from a fixed epoch. */
  readonly clock?: Clock;
}

/** Everything the fakes recorded, in call order. */
export interface TestCaptures {
  /** Every `logger` call. */
  readonly logs: readonly LogCapture[];
  /** Every `telemetry.track` and `trackImmediate` call. */
  readonly events: readonly EventCapture[];
  /** Every `telemetry.span`, with its attributes and events. */
  readonly spans: readonly SpanCapture[];
  /** Every `auth.fetch` call. */
  readonly requests: readonly RecordedRequest[];
  /** Every `ui` call (spinner and progress), in call order. */
  readonly ui: readonly UiEvent[];
  /** Every `process.spawn` that started a scripted process, with whether it was killed. */
  readonly processes: readonly ProcessCapture[];
}

export type TestContext = HeadlessContext & { readonly captures: TestCaptures };

const DEFAULT_USER = { userId: "test-user", userName: "Test User" } as const;

/**
 * A deterministic `HeadlessContext` with every port faked, `ui` included (REQ-TKIT-02, 03). It reads no clock, random
 * source, environment, file system or network (REQ-TKIT-07).
 */
export const createTestContext = (options: TestContextOptions = {}): TestContext => {
  const env = options.env ?? {};
  const permissions: GrantedPermissions = {
    auth: options.grantedPermissions?.auth ?? true,
    env: [...(options.grantedPermissions?.env ?? Object.keys(env))],
    spawn: [...(options.grantedPermissions?.spawn ?? ["*"])],
  };
  const session =
    options.session === undefined
      ? { ...DEFAULT_USER, scopes: [...(options.scopes ?? [])] }
      : options.session;

  const logs: LogCapture[] = [];
  const events: EventCapture[] = [];
  const spans: SpanCapture[] = [];
  const requests: RecordedRequest[] = [];
  const ui: UiEvent[] = [];
  const processes: ProcessCapture[] = [];
  const clock = options.clock ?? createCounterClock();

  return {
    addonId: options.addonId ?? "test-addon",
    trustTier: options.trustTier ?? "official",
    permissions,
    config: createConfigFake({
      env,
      grantedEnv: permissions.env,
      cwd: options.cwd ?? "/workspace",
      cliSettings: { theme: "dark", telemetryEnabled: false, ...options.cliSettings },
      addonSettings: options.addonSettings ?? {},
    }),
    logger: createLoggerFake(logs),
    telemetry: createTelemetryFake(events, spans, clock).port,
    auth: createAuthFake({ granted: permissions.auth, session, http: options.http }, requests),
    process: createProcessFake({ granted: permissions.spawn, handler: options.process }, processes),
    ui: createUiFake(ui),
    captures: { logs, events, spans, requests, ui, processes },
  };
};
