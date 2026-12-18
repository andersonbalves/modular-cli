import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import type { PolicySourcePort } from "@modular-cli/engine";
import { createCli } from "./create-cli.js";
import { npmCommandFor } from "./npm-command.js";
import { wire } from "./wire.js";

const EXIT_INTERRUPTED = 130;

const writeOut = (text: string): void => void process.stdout.write(text);
const writeErr = (text: string): void => void process.stderr.write(text);

/** Exits once both streams have flushed, so piped output is never cut. */
const exitAfterFlush = (code: number): never => {
  process.stdout.write("", () => process.stderr.write("", () => process.exit(code)));
  return undefined as never;
};

const ownPackageJson = (): { version: string; dependencies?: Record<string, string> } =>
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    version: string;
    dependencies?: Record<string, string>;
  };

/**
 * The `@modular-cli/sdk` line this CLI was built against (addon compatibility, REQ-UPD-05). Dev
 * builds depend on `x.y.z-dev.<stamp>`; the line is `x.y.z`, which standard semver ranges admit.
 */
const sdkVersionOfPackage = (): string =>
  (ownPackageJson().dependencies?.["@modular-cli/sdk"] ?? "0.0.0").replace(/-.*/, "");

// Last resort (REQ-EXEC-07): nothing escapes as a stack trace.
const lastResort = (): void => {
  if (process.argv.includes("--json")) {
    writeOut(
      `${JSON.stringify({
        schemaVersion: 1,
        ok: false,
        error: {
          category: "INTERNAL",
          code: "UNEXPECTED_FAILURE",
          message: "Erro inesperado na CLI.",
          source: "host",
        },
      })}\n`,
    );
  } else {
    writeErr("✖ [INTERNAL] Erro inesperado na CLI.\n");
  }
  exitAfterFlush(1);
};

export interface RunProcessOptions {
  /** Replaces the embedded policy. Only the acceptance entry sets it; `bin.ts` never does (ADR 0009). */
  readonly policySource?: PolicySourcePort;
  /** Development and acceptance entries use the system npm. */
  readonly development?: boolean;
}

/** Runs the CLI as the current process: signal and last-resort handlers, one run, flushed exit. */
export const runProcess = async (options: RunProcessOptions = {}): Promise<never> => {
  process.on("uncaughtException", lastResort);
  process.on("unhandledRejection", lastResort);

  // First SIGINT aborts the running command and waits for it to settle; the second exits at once (REQ-CMD-09).
  const controller = new AbortController();
  process.on("SIGINT", () => {
    if (controller.signal.aborted) process.exit(EXIT_INTERRUPTED);
    controller.abort();
  });

  const runtime = await wire(
    {
      env: process.env,
      cwd: process.cwd(),
      platform: process.platform,
      userHome: homedir(),
      version: ownPackageJson().version,
      sdkVersion: sdkVersionOfPackage(),
      ...(() => {
        const npmCommand = npmCommandFor(
          process.execPath,
          process.platform,
          options.development === true,
        );
        return npmCommand === undefined ? {} : { npmCommand };
      })(),
      stdinIsTty: process.stdin.isTTY === true,
      stdoutIsTty: process.stdout.isTTY === true,
      ...(process.stdout.columns === undefined ? {} : { stdoutColumns: process.stdout.columns }),
      ...(process.stdout.isTTY === true && typeof process.stdout.getColorDepth === "function"
        ? { stdoutColorDepth: process.stdout.getColorDepth() }
        : {}),
      stderrIsTty: process.stderr.isTTY === true,
      ...(process.stderr.columns === undefined ? {} : { stderrColumns: process.stderr.columns }),
      stdout: writeOut,
      stderr: writeErr,
    },
    options.policySource === undefined ? {} : { policySource: options.policySource },
  );
  return exitAfterFlush(await createCli(runtime).run(process.argv.slice(2), controller.signal));
};
