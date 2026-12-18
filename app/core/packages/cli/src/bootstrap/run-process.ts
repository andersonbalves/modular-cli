import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import type { PolicySourcePort } from "@modular-cli/engine";
import { isWatchRequest } from "../domain/watch/watch-plan.js";
import { npmCommandFor } from "./npm-command.js";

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
  /** Extra roots the supervisor watches under `--watch`. Honored only with `development` (REQ-CMD-11). */
  readonly extraRoots?: readonly string[];
  /** Linked package roots that must use the Host's shared packages. Honored only with `development` (REQ-DEV-12). */
  readonly guardedRoots?: readonly string[];
}

/** Runs the CLI as the current process: signal and last-resort handlers, one run, flushed exit. */
export const runProcess = async (options: RunProcessOptions = {}): Promise<never> => {
  process.on("uncaughtException", lastResort);
  process.on("unhandledRejection", lastResort);

  const development = options.development === true;
  if (isWatchRequest(process.argv.slice(2))) {
    // Before the boot: the supervisor loads no engine, react or ink (REQ-CMD-11).
    const { runWatchMain } = await import("./watch-main.js");
    const code = await runWatchMain(
      {
        argv: process.argv.slice(2),
        env: process.env,
        cwd: process.cwd(),
        platform: process.platform,
        execPath: process.execPath,
        execArgv: process.execArgv,
        entry: process.argv[1] ?? "",
        stdinIsTty: process.stdin.isTTY === true,
        stderrIsTty: process.stderr.isTTY === true,
        stdin: process.stdin as { setRawMode?: (mode: boolean) => unknown },
        writeStdout: writeOut,
        writeStderr: writeErr,
        onInterrupt: (listener) => {
          process.on("SIGINT", listener);
          return () => void process.off("SIGINT", listener);
        },
      },
      development && options.extraRoots !== undefined ? { extraRoots: options.extraRoots } : {},
    );
    return exitAfterFlush(code);
  }

  // First SIGINT aborts the running command and waits for it to settle; the second exits at once (REQ-CMD-09).
  const controller = new AbortController();
  const interrupt = (): void => {
    if (controller.signal.aborted) process.exit(EXIT_INTERRUPTED);
    controller.abort();
  };
  process.on("SIGINT", interrupt);
  // Under the supervisor a stop request ends the command like the first Ctrl+C, so Ink unmounts and
  // the terminal is restored (REQ-WATCH-07, design D5).
  if (process.env["MODULAR_CLI_WATCH_CHILD"] === "1") process.on("SIGTERM", interrupt);

  const [{ wire }, { createCli }] = await Promise.all([
    import("./wire.js"),
    import("./create-cli.js"),
  ]);
  const guardedRoots = development ? (options.guardedRoots ?? []) : [];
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
    {
      ...(options.policySource === undefined ? {} : { policySource: options.policySource }),
      ...(guardedRoots.length === 0 ? {} : { guardedRoots }),
    },
  );
  return exitAfterFlush(await createCli(runtime).run(process.argv.slice(2), controller.signal));
};
