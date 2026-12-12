#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createCli } from "./bootstrap/create-cli.js";
import { wire } from "./bootstrap/wire.js";

const EXIT_INTERRUPTED = 130;

const writeOut = (text: string): void => void process.stdout.write(text);
const writeErr = (text: string): void => void process.stderr.write(text);

/** Exits once both streams have flushed, so piped output is never cut. */
const exitAfterFlush = (code: number): never => {
  process.stdout.write("", () => process.stderr.write("", () => process.exit(code)));
  return undefined as never;
};

const versionOfPackage = (): string => {
  const text = readFileSync(new URL("../package.json", import.meta.url), "utf8");
  return (JSON.parse(text) as { version: string }).version;
};

// Last resort (REQ-EXEC-07): nothing escapes as a stack trace.
const lastResort = (): void => {
  const json = process.argv.includes("--json");
  if (json) {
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
process.on("uncaughtException", lastResort);
process.on("unhandledRejection", lastResort);

// First SIGINT aborts the running command and waits for it to settle; the second exits at once (REQ-CMD-09).
const controller = new AbortController();
process.on("SIGINT", () => {
  if (controller.signal.aborted) process.exit(EXIT_INTERRUPTED);
  controller.abort();
});

const runtime = await wire({
  env: process.env,
  cwd: process.cwd(),
  platform: process.platform,
  userHome: homedir(),
  version: versionOfPackage(),
  stdinIsTty: process.stdin.isTTY === true,
  stdoutIsTty: process.stdout.isTTY === true,
  stdout: writeOut,
  stderr: writeErr,
});
const code = await createCli(runtime).run(process.argv.slice(2), controller.signal);
exitAfterFlush(code);
