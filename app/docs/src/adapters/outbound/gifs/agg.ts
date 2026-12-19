import { spawn } from "node:child_process";
import { err, ok, type Result } from "neverthrow";

export const AGG_INSTALL_PAGE = "https://github.com/asciinema/agg#installation";
/** The version these GIFs were tuned with; other versions work but may encode differently. */
export const AGG_TESTED_VERSION = "1.9.0";

export type GifError = Readonly<{
  kind: "converter-missing" | "conversion-failed";
  message: string;
}>;

/** Catppuccin Mocha: background, foreground, then the 8 normal and 8 bright ANSI colors. */
const THEME = [
  "1e1e2e",
  "cdd6f4",
  "45475a",
  "f38ba8",
  "a6e3a1",
  "f9e2af",
  "89b4fa",
  "f5c2e7",
  "94e2d5",
  "bac2de",
  "585b70",
  "f38ba8",
  "a6e3a1",
  "f9e2af",
  "89b4fa",
  "f5c2e7",
  "94e2d5",
  "a6adc8",
].join(",");

const STDERR_LIMIT = 600;

const missing = (command: string): GifError => ({
  kind: "converter-missing",
  message: `agg não foi encontrado (${command}). Instale-o em ${AGG_INSTALL_PAGE} (versão testada: ${AGG_TESTED_VERSION}) e repita.`,
});

/** Strip anything that looks like a credential and cap the length before it reaches a log. */
const redact = (text: string): string =>
  text
    .replace(/\b[\w-]*(?:TOKEN|SECRET|PASSWORD|KEY|CREDENTIAL)[\w-]*=\S+/gi, "[redacted]")
    .slice(0, STDERR_LIMIT);

type Run = Readonly<{ code: number | null; stdout: string; stderr: string; spawnFailed: boolean }>;

const run = (command: string, args: readonly string[], signal: AbortSignal): Promise<Run> =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], signal });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout = (stdout + chunk).slice(0, 4000)));
    child.stderr.on("data", (chunk: Buffer) => (stderr = (stderr + chunk).slice(0, 4000)));
    child.once("error", () => resolve({ code: null, stdout, stderr, spawnFailed: true }));
    child.once("close", (code) => resolve({ code, stdout, stderr, spawnFailed: false }));
  });

/** The installed converter's version, or the error that names `agg` and where to install it. */
export async function aggVersion(
  command = "agg",
  signal: AbortSignal = new AbortController().signal,
): Promise<Result<string, GifError>> {
  const result = await run(command, ["--version"], signal);
  const version = /(\d+\.\d+\.\d+)/.exec(result.stdout)?.[1];
  return result.spawnFailed || result.code !== 0 || !version ? err(missing(command)) : ok(version);
}

/** Convert one cast to a GIF that loops forever (no `--no-loop`). */
export async function convertCast(
  request: Readonly<{ command?: string; cast: string; gif: string; signal: AbortSignal }>,
): Promise<Result<void, GifError>> {
  const command = request.command ?? "agg";
  const result = await run(
    command,
    [
      "--theme",
      THEME,
      "--idle-time-limit",
      "1.5",
      "--last-frame-duration",
      "2",
      "--fps-cap",
      "15",
      request.cast,
      request.gif,
    ],
    request.signal,
  );
  if (result.spawnFailed) return err(missing(command));
  if (result.code !== 0)
    return err({
      kind: "conversion-failed",
      message: `agg falhou com código ${result.code}: ${redact(result.stderr)}`,
    });
  return ok(undefined);
}
