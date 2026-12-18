/**
 * Public addon conformance (REQ-TKIT-08). Flow: `verify-addon.flow.mmd`. The manifest is judged first;
 * fixtures run only on a manifest the host would accept, against the deterministic fakes. Reports
 * carry codes and command paths, never thrown values.
 */
import { errAsync, type Result } from "neverthrow";
import { EXIT_CODES } from "../domain/errors/categories.js";
import { isCliError, isValidErrorCode, type CliError } from "../domain/errors/cli-error.js";
import { toEnvelope } from "../domain/errors/envelope.js";
import { sdkErrors } from "../domain/errors/error-codes.js";
import type { CliErrorCategory } from "../domain/errors/categories.js";
import type { CommandInput, ExecutionEnv } from "../domain/execution/execution-env.js";
import type { HeadlessOutput, JsonValue } from "../domain/execution/headless-output.js";
import { resolveExecutionMode } from "../domain/execution/resolve-mode.js";
import { SUPPORTED_API_VERSIONS } from "../domain/manifest/api-version.js";
import type {
  CommandDefinition,
  TuiView,
  TuiViewProps,
} from "../domain/manifest/command-definition.js";
import type { AddonManifest } from "../domain/manifest/manifest.js";
import { validateManifest } from "../domain/manifest/validate-manifest.js";
import {
  createTestContext,
  type TestContext,
  type TestContextOptions,
} from "./create-test-context.js";
import { instrumentLoaders, type LoaderCall } from "./instrument-loaders.js";
import { sameJson } from "./json-equality.js";
import { decodeBlocks } from "../domain/presentation/decode-blocks.js";
import { captureTerminalWrites } from "./instrument-terminal.js";
import { runCommand } from "./run-command.js";

export type AddonCheckId =
  | "manifest"
  | "api-version"
  | "lazy-loading"
  | "headless"
  | "blocks"
  | "terminal-writes"
  | "serialization"
  | "errors"
  | "cancellation"
  | "views";

/** `missing`: required evidence was not provided or could not be produced; it never passes. */
export type AddonCheckStatus = "passed" | "failed" | "missing" | "not-applicable";

export interface AddonFinding {
  readonly code: string;
  /** Command path, space separated. */
  readonly command?: string;
  /** SDK validation text: the manifest checks, and the first issue of an invalid block. */
  readonly message?: string;
}

export interface AddonCheck {
  readonly id: AddonCheckId;
  readonly status: AddonCheckStatus;
  readonly findings: readonly AddonFinding[];
}

export interface AddonReport {
  /** Every check passed or does not apply. */
  readonly passed: boolean;
  readonly checks: readonly AddonCheck[];
}

export type ExpectedOutcome =
  | { readonly ok: true; readonly data?: JsonValue }
  | { readonly ok: false; readonly category: CliErrorCategory; readonly code: string };

export interface AddonFixture {
  /** The command path, as segments or space separated. */
  readonly command: string | readonly string[];
  /** Default: no arguments and no options. */
  readonly input?: CommandInput;
  /** Options of the fake context. `addonId` defaults to the manifest id. */
  readonly context?: TestContextOptions;
  /** Runs the command headless and compares the outcome. */
  readonly expect?: ExpectedOutcome;
  /** Runs the command with the run already cancelled; it must end in a `CANCELLED` failure. */
  readonly cancel?: boolean;
  /** A disposable renderer for the command's view; throwing fails the check. */
  readonly renderView?: (view: TuiView, props: TuiViewProps) => unknown;
}

export interface VerifyAddonInput {
  readonly manifest: unknown;
  readonly fixtures: readonly AddonFixture[];
  /** API versions of the targeted host. Default: the ones this SDK implements. */
  readonly supportedApiVersions?: readonly number[];
  /** Deadline for one handler or view. Default 5000. */
  readonly timeoutMs?: number;
}

const CHECK_ORDER: readonly AddonCheckId[] = [
  "manifest",
  "api-version",
  "lazy-loading",
  "headless",
  "blocks",
  "terminal-writes",
  "serialization",
  "errors",
  "cancellation",
  "views",
];

const HEADLESS_CHECKS = [
  "headless",
  "blocks",
  "terminal-writes",
  "serialization",
  "errors",
] as const satisfies readonly AddonCheckId[];

const NO_TTY: ExecutionEnv = {
  isTty: false,
  isCi: true,
  jsonOutput: true,
  forceNoTui: false,
  simulateTui: false,
};

const EMPTY_INPUT: CommandInput = { args: {}, options: {} };
const DEFAULT_TIMEOUT_MS = 5000;
const TIMED_OUT = Symbol("timed-out");

/** What one check gathered while the fixtures ran. */
interface Evidence {
  readonly findings: AddonFinding[];
  /** Something was actually exercised. */
  observed: boolean;
  /** Required evidence is absent. */
  incomplete: boolean;
  applicable: boolean;
}

const emptyEvidence = (): Evidence => ({
  findings: [],
  observed: false,
  incomplete: false,
  applicable: true,
});

const statusOf = (evidence: Evidence): AddonCheckStatus => {
  if (evidence.findings.length > 0) return "failed";
  if (!evidence.applicable) return "not-applicable";
  return evidence.observed && !evidence.incomplete ? "passed" : "missing";
};

const reportOf = (evidence: Readonly<Record<AddonCheckId, Evidence>>): AddonReport => {
  const checks = CHECK_ORDER.map((id) => ({
    id,
    status: statusOf(evidence[id]),
    findings: evidence[id].findings,
  }));
  return {
    passed: checks.every(({ status }) => status === "passed" || status === "not-applicable"),
    checks,
  };
};

const commandKey = (command: AddonFixture["command"]): string =>
  typeof command === "string" ? command : command.join(" ");

const within = async <T>(work: Promise<T>, timeoutMs: number): Promise<T | typeof TIMED_OUT> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
};

const contextFor = (manifest: AddonManifest, fixture: AddonFixture): TestContext =>
  createTestContext({ addonId: manifest.id, ...fixture.context });

/** Mirrors the host after the first SIGINT: `context.signal` aborted and requests cancelled. */
const cancelledContext = (
  context: TestContext,
): TestContext & { readonly signal: AbortSignal } => ({
  ...context,
  auth: { ...context.auth, fetch: () => errAsync(sdkErrors.operationCancelled()) },
  signal: AbortSignal.abort(),
});

const isWellFormed = (error: CliError): boolean =>
  isCliError(error) && isValidErrorCode(error.code) && Object.hasOwn(EXIT_CODES, error.category);

const matches = (expected: ExpectedOutcome, outcome: Result<HeadlessOutput, CliError>): boolean => {
  if (!expected.ok) {
    return (
      outcome.isErr() &&
      outcome.error.category === expected.category &&
      outcome.error.code === expected.code
    );
  }
  return (
    outcome.isOk() && (expected.data === undefined || sameJson(expected.data, outcome.value.data))
  );
};

/** Whether the public envelope, written and read back, agrees with the logical outcome. */
const survivesEnvelope = (outcome: Result<HeadlessOutput, CliError>, source: string): boolean => {
  try {
    const written = toEnvelope(outcome, source);
    const read = JSON.parse(JSON.stringify(written)) as typeof written;
    if (outcome.isErr()) return !read.ok && read.error.code === outcome.error.code;
    return read.ok && sameJson(outcome.value.data, read.data);
  } catch {
    return false;
  }
};

interface Run {
  readonly manifest: AddonManifest;
  readonly command: CommandDefinition;
  readonly fixture: AddonFixture;
  readonly key: string;
  readonly timeoutMs: number;
  readonly evidence: Record<AddonCheckId, Evidence>;
}

const runHeadless = async (run: Run, expected: ExpectedOutcome): Promise<void> => {
  const { manifest, command, fixture, key, evidence } = run;
  const input = fixture.input ?? EMPTY_INPUT;
  const fail = (check: AddonCheckId, code: string) =>
    evidence[check].findings.push({ code, command: key });
  evidence.headless.observed = true;
  try {
    resolveExecutionMode(command, input, NO_TTY);
  } catch {
    fail("headless", "MODE_RESOLUTION_FAILED");
  }
  evidence.blocks.observed = true;
  evidence["terminal-writes"].observed = true;
  const captured = await within(
    captureTerminalWrites(() => runCommand(command, contextFor(manifest, fixture), input)),
    run.timeoutMs,
  );
  if (captured === TIMED_OUT) return void fail("headless", "TIMED_OUT");
  const { value: outcome, writes } = captured;
  // A direct write bypasses the host's presentation; it is a finding, never a reason to stop.
  if (writes > 0) fail("terminal-writes", "TERMINAL_WRITE");
  if (outcome.isOk() && outcome.value.blocks !== undefined) {
    const decoded = decodeBlocks(outcome.value.blocks, manifest.id);
    if (decoded.isErr()) {
      evidence.blocks.findings.push({
        code: "INVALID_BLOCKS",
        command: key,
        message: String(decoded.error.details?.["issue"] ?? decoded.error.message),
      });
    }
  }
  if (outcome.isErr() && !isWellFormed(outcome.error)) {
    return void fail("errors", "INVALID_ERROR");
  }
  if (outcome.isErr() && outcome.error.code === "UNEXPECTED_FAILURE") {
    return void fail("headless", "UNEXPECTED_FAILURE");
  }
  evidence.serialization.observed = true;
  if (!survivesEnvelope(outcome, manifest.id)) fail("serialization", "DATA_NOT_SERIALIZABLE");
  if (!matches(expected, outcome)) return void fail("headless", "OUTCOME_MISMATCH");
  if (!expected.ok) evidence.errors.observed = true;
};

const runCancelled = async (run: Run): Promise<void> => {
  const { manifest, command, fixture, key, evidence } = run;
  evidence.cancellation.observed = true;
  const outcome = await within(
    runCommand(command, cancelledContext(contextFor(manifest, fixture)), fixture.input),
    run.timeoutMs,
  );
  if (outcome === TIMED_OUT) {
    evidence.cancellation.findings.push({ code: "TIMED_OUT", command: key });
  } else if (!(outcome.isErr() && outcome.error.category === "CANCELLED")) {
    evidence.cancellation.findings.push({ code: "CANCELLATION_IGNORED", command: key });
  }
};

const runView = async (
  run: Run,
  renderView: NonNullable<AddonFixture["renderView"]>,
): Promise<void> => {
  const { manifest, command, fixture, key, evidence } = run;
  const render = async (): Promise<void> => {
    const module = await command.loadTui?.();
    if (typeof module?.View !== "function") throw new TypeError("no View");
    await renderView(module.View, {
      input: fixture.input ?? EMPTY_INPUT,
      context: contextFor(manifest, fixture),
      onExit: () => undefined,
    });
  };
  evidence.views.observed = true;
  try {
    if ((await within(render(), run.timeoutMs)) === TIMED_OUT) {
      evidence.views.findings.push({ code: "TIMED_OUT", command: key });
    }
  } catch {
    evidence.views.findings.push({ code: "VIEW_FAILED", command: key });
  }
};

const lazyFindings = (calls: readonly LoaderCall[], allowView: boolean): readonly AddonFinding[] =>
  calls.flatMap(({ command, loader, deferred }) => [
    ...(deferred ? [] : [{ code: "LOADER_NOT_DEFERRED", command }]),
    ...(loader === "loadTui" && !allowView ? [{ code: "VIEW_LOADED_WITHOUT_TUI", command }] : []),
  ]);

/** Records what each command still lacks, so an unexercised command can never pass. */
const requireEvidence = (
  manifest: AddonManifest,
  fixtures: readonly AddonFixture[],
  evidence: Record<AddonCheckId, Evidence>,
): void => {
  const has = (key: string, wanted: (fixture: AddonFixture) => boolean): boolean =>
    fixtures.some((fixture) => commandKey(fixture.command) === key && wanted(fixture));
  for (const command of manifest.commands) {
    const key = command.path.join(" ");
    if (
      command.loadHeadless !== undefined &&
      !has(key, (fixture) => fixture.expect !== undefined)
    ) {
      evidence.headless.incomplete = true;
    }
    if (command.loadTui !== undefined && !has(key, (fixture) => fixture.renderView !== undefined)) {
      evidence.views.incomplete = true;
    }
  }
  evidence.views.applicable = manifest.commands.some((command) => command.loadTui !== undefined);
  // An addon made only of views has nothing to run headless.
  const headlessApplicable = manifest.commands.some(
    (command) => command.loadHeadless !== undefined,
  );
  for (const check of HEADLESS_CHECKS) evidence[check].applicable = headlessApplicable;
  // Requests made through the session are what a cancelled run has to interrupt.
  evidence.cancellation.applicable =
    manifest.permissions?.auth === true || fixtures.some((fixture) => fixture.cancel === true);
};

const runFixtures = async (
  original: AddonManifest,
  input: VerifyAddonInput,
  evidence: Record<AddonCheckId, Evidence>,
): Promise<void> => {
  const loaders = instrumentLoaders(original.commands);
  let seen = 0;
  const observeLoaders = (allowView: boolean): void => {
    const calls = loaders.calls.slice(seen);
    seen = loaders.calls.length;
    if (calls.length > 0) evidence["lazy-loading"].observed = true;
    evidence["lazy-loading"].findings.push(...lazyFindings(calls, allowView));
  };
  try {
    for (const fixture of input.fixtures) {
      const key = commandKey(fixture.command);
      const command = original.commands.find((candidate) => candidate.path.join(" ") === key);
      if (command === undefined) {
        evidence.headless.findings.push({ code: "UNKNOWN_COMMAND", command: key });
        continue;
      }
      const run: Run = {
        manifest: original,
        command,
        fixture,
        key,
        timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        evidence,
      };
      if (fixture.expect !== undefined) await runHeadless(run, fixture.expect);
      if (fixture.cancel === true) await runCancelled(run);
      observeLoaders(false);
      if (fixture.renderView !== undefined) await runView(run, fixture.renderView);
      observeLoaders(true);
    }
  } finally {
    loaders.restore();
  }
};

/**
 * Checks an addon the way the host would see it, without a TTY, credentials or network. It executes
 * the addon's own handlers and views: run it on code you trust, such as in the addon's test suite.
 */
export const verifyAddon = async (input: VerifyAddonInput): Promise<AddonReport> => {
  const evidence = Object.fromEntries(CHECK_ORDER.map((id) => [id, emptyEvidence()])) as Record<
    AddonCheckId,
    Evidence
  >;
  const supported = input.supportedApiVersions ?? SUPPORTED_API_VERSIONS;
  const validated = validateManifest(input.manifest);

  if (validated.isErr()) {
    const { code, message } = validated.error;
    const check = code === "UNSUPPORTED_API_VERSION" ? "api-version" : "manifest";
    evidence[check].findings.push({ code, message });
    return reportOf(evidence);
  }
  evidence.manifest.observed = true;
  evidence["api-version"].observed = true;
  if (!supported.includes(validated.value.apiVersion)) {
    const error = sdkErrors.unsupportedApiVersion(validated.value.apiVersion, supported);
    evidence["api-version"].findings.push({ code: error.code, message: error.message });
    return reportOf(evidence);
  }

  // The original object, not the decoded copy: its loaders are what the addon itself can reach.
  const original = input.manifest as AddonManifest;
  requireEvidence(original, input.fixtures, evidence);
  await runFixtures(original, input, evidence);
  return reportOf(evidence);
};
