// @modular-cli/sdk/testing: deterministic fakes for addon tests. Never loaded by the host (REQ-TKIT-01).
export {
  createTestContext,
  type TestCaptures,
  type TestContext,
  type TestContextOptions,
} from "./testing/create-test-context.js";
export { runCommand } from "./testing/run-command.js";
export {
  verifyAddon,
  type AddonCheck,
  type AddonCheckId,
  type AddonCheckStatus,
  type AddonFinding,
  type AddonFixture,
  type AddonReport,
  type ExpectedOutcome,
  type VerifyAddonInput,
} from "./testing/verify-addon.js";
export {
  httpTransportFailure,
  type HttpHandler,
  type HttpTransportFailure,
  type RecordedRequest,
} from "./testing/fakes/auth-fake.js";
export { FIXED_EPOCH, createCounterClock, type Clock } from "./testing/fakes/clock.js";
export type { LogCapture, LogLevel } from "./testing/fakes/logger-fake.js";
export type {
  EventCapture,
  SpanCapture,
  SpanEventCapture,
} from "./testing/fakes/telemetry-fake.js";
export { type UiEvent } from "./testing/fakes/ui-fake.js";
export type {
  ProcessCapture,
  ProcessHandler,
  ScriptedProcess,
  ScriptedProcessIo,
} from "./testing/fakes/process-fake.js";
export { renderBlocks, type RenderBlocksOptions } from "./testing/render-blocks.js";
