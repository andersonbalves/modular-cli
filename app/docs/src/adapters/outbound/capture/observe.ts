import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { performance } from "node:perf_hooks";
import * as pty from "node-pty";
import xterm from "@xterm/headless";
import type { Scenario } from "../../../domain/documentation/capture/scenario.ts";
import type { Observation } from "../../../domain/documentation/capture/validation.ts";
import { isSafe, validate } from "../../../domain/documentation/capture/validation.ts";
import type { CaptureWorkspace } from "./prepare.ts";

type OutputEvent = readonly [number, "o", string];
export type Recording = Readonly<{
  scenario: Scenario;
  stdout: string;
  stderr: string;
  events: readonly OutputEvent[];
  screens: readonly string[];
}>;
const limit = 2 * 1024 * 1024;

function secretValues(): readonly string[] {
  return Object.entries(process.env)
    .filter(
      ([key, value]) =>
        /TOKEN|SECRET|PASSWORD|PRIVATE_KEY|CREDENTIAL/i.test(key) &&
        value !== undefined &&
        value.length >= 8,
    )
    .map(([, value]) => value ?? "");
}

export async function scenarioEnvironment(
  workspace: CaptureWorkspace,
  scenario: Scenario,
): Promise<NodeJS.ProcessEnv> {
  const home = await mkdtemp(join(workspace.root, `${scenario.id}-`));
  const cliHome = join(home, "cli");
  await mkdir(cliHome);
  await writeFile(
    join(cliHome, "config.yaml"),
    "cli:\n  telemetry:\n    enabled: false\n  showFarewell: false\n",
  );
  const examples = join(workspace.snapshot, "app/addons-examples/packages");
  // The Devin demo runs the addon against `demo/devin`, a scripted agent, never the real Devin (REQ-GIF-07).
  const devin = scenario.argv[0] === "devin";
  return workspace.environment({
    ...(devin
      ? {
          PATH: `${join(examples, "devin/demo")}${delimiter}${process.env.PATH ?? "/usr/bin:/bin"}`,
        }
      : {}),
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    MODULAR_CLI_HOME: cliHome,
    // Set here, never by a scenario file: the planner rejects any environment key (ADR 0019).
    MODULAR_CLI_DEV_ADDONS: ["hello", "showcase", ...(devin ? ["devin"] : [])]
      .map((name) => join(examples, name))
      .join(","),
    TERM: "xterm-256color",
    FORCE_COLOR: "1",
  });
}

export async function captureScenario(
  workspace: CaptureWorkspace,
  scenario: Scenario,
): Promise<Recording> {
  const env = await scenarioEnvironment(workspace, scenario);
  const cwd = join(workspace.snapshot, "app/core");
  const entry = join(cwd, "packages/cli/dev/bin-dev.mjs");
  return captureProcess(entry, cwd, env, scenario, workspace.signal);
}

export async function captureProcess(
  entry: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  scenario: Scenario,
  signal: AbortSignal,
): Promise<Recording> {
  const secrets = secretValues();
  const captured =
    scenario.mode === "static"
      ? await captureStreams(entry, cwd, env, scenario, signal)
      : await capturePty(entry, cwd, env, scenario, signal);
  const checked = validate(scenario, captured.observation, secrets);
  if (checked.isErr())
    throw new Error(`${scenario.id}: ${checked.error.reason}; run task docs:verify`);
  const combined = captured.events.map((event) => event[2]).join("");
  if (!isSafe(combined, secrets))
    throw new Error(`${scenario.id}: unsafe terminal output; run task docs:verify`);
  return {
    scenario,
    stdout: checked.value.stdout,
    stderr: checked.value.stderr,
    screens: checked.value.screens,
    events: captured.events,
  };
}

type Capture = Readonly<{ observation: Observation; events: readonly OutputEvent[] }>;
async function captureStreams(
  entry: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  scenario: Scenario,
  signal: AbortSignal,
): Promise<Capture> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [entry, ...scenario.argv], {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let stdout = "";
    let stderr = "";
    let reason = "";
    const stdoutDecoder = new StringDecoder("utf8");
    const stderrDecoder = new StringDecoder("utf8");
    const stop = (why: string) => {
      reason ||= why;
      try {
        if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        /* exited */
      }
    };
    const abort = () => stop("interrupted");
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    const timer = setTimeout(() => stop("deadline exceeded"), scenario.deadlineMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += stdoutDecoder.write(chunk);
      if (Buffer.byteLength(stdout) > limit) stop("output limit exceeded");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += stderrDecoder.write(chunk);
      if (Buffer.byteLength(stderr) > limit) stop("output limit exceeded");
    });
    child.once("error", () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(new Error(`${scenario.id}: could not start CLI`));
    });
    child.once("close", (exitCode) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      stdout += stdoutDecoder.end();
      stderr += stderrDecoder.end();
      if (reason) reject(new Error(`${scenario.id}: ${reason}`));
      else resolve({ observation: { exitCode, stdout, stderr, screens: [] }, events: [] });
    });
  });
}

async function capturePty(
  entry: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  scenario: Scenario,
  signal: AbortSignal,
): Promise<Capture> {
  const terminal = new xterm.Terminal({
    cols: scenario.columns,
    rows: scenario.rows,
    allowProposedApi: true,
    scrollback: 0,
  });
  const child = pty.spawn(process.execPath, [entry, ...scenario.argv], {
    name: "xterm-256color",
    cols: scenario.columns,
    rows: scenario.rows,
    cwd,
    env: Object.fromEntries(
      Object.entries(env).filter((item): item is [string, string] => typeof item[1] === "string"),
    ),
  });
  const started = performance.now();
  const events: OutputEvent[] = [];
  const screens: string[] = [];
  let raw = "";
  let inputIndex = 0;
  let queue = Promise.resolve();
  let failure = "";
  let pendingConfirmation: string | null = null;
  const screen = () =>
    Array.from(
      { length: terminal.rows },
      (_, index) => terminal.buffer.active.getLine(index)?.translateToString(true) ?? "",
    ).join("\n");
  const stop = (why: string) => {
    failure ||= why;
    try {
      child.kill("SIGKILL");
    } catch {
      /* exited */
    }
  };
  const abort = () => stop("interrupted");
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timer = setTimeout(() => stop("deadline exceeded"), scenario.deadlineMs);
  child.onData((data) => {
    raw += data;
    if (Buffer.byteLength(raw) > limit) {
      stop("output limit exceeded");
      return;
    }
    events.push([Math.max(0, (performance.now() - started) / 1000), "o", data]);
    queue = queue
      .then(() => new Promise<void>((resolve) => terminal.write(data, resolve)))
      .then(async () => {
        const visible = screen();
        screens.push(visible);
        if (pendingConfirmation !== null) {
          if (visible.includes(pendingConfirmation)) {
            pendingConfirmation = null;
            inputIndex++;
            child.write("\r");
          }
          return;
        }
        const next = scenario.input[inputIndex];
        if (!next || !visible.includes(next.after)) return;
        // Ink renders before its input effects are necessarily subscribed. Wait briefly,
        // then confirm only after the typed text is visible, so chunk timing is irrelevant.
        await new Promise<void>((resolve) => setTimeout(resolve, 100 + (next.pauseMs ?? 0)));
        if (failure || signal.aborted) return;
        if (next.text.endsWith("\r") && next.text.length > 1) {
          pendingConfirmation = next.text.slice(0, -1);
          child.write(pendingConfirmation);
        } else {
          inputIndex++;
          child.write(next.text);
        }
      });
  });
  return new Promise((resolve, reject) => {
    child.onExit(({ exitCode, signal: exitSignal }) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      void queue
        .then(() => {
          terminal.dispose();
          if (failure)
            reject(
              new Error(
                `${scenario.id}: ${failure}; completed ${inputIndex}/${scenario.input.length} input steps; ${events.length} output chunks`,
              ),
            );
          else if (inputIndex !== scenario.input.length)
            reject(new Error(`${scenario.id}: required prompt or state was not observed`));
          else
            resolve({
              observation: {
                exitCode: exitSignal ? null : exitCode,
                stdout: raw,
                stderr: "",
                screens,
              },
              events,
            });
        })
        .catch(() => reject(new Error(`${scenario.id}: terminal rendering failed`)));
    });
  });
}

export function asciicast(recording: Recording, title?: string): string {
  const { scenario } = recording;
  const header = {
    version: 2,
    width: scenario.columns,
    height: scenario.rows,
    title: title ?? `modular-cli ${scenario.argv.join(" ")}`,
    env: { TERM: "xterm-256color" },
  };
  return (
    [JSON.stringify(header), ...recording.events.map((event) => JSON.stringify(event))].join("\n") +
    "\n"
  );
}
