import type { CliError, ProcessPort } from "@modular-cli/sdk";

export const DEVIN_NOT_FOUND_HINT =
  "Instale o Devin CLI e confirme que `devin` está no PATH, ou aponte o executável com `modular-cli config addon devin set binaryPath <caminho>`.";

const withHint = (error: CliError): CliError =>
  error.code === "EXECUTABLE_NOT_FOUND" ? { ...error, hint: DEVIN_NOT_FOUND_HINT } : error;

/** The process port with Devin's install hint on a missing executable (REQ-DEVIN-03). */
export const withDevinHints = (port: ProcessPort): ProcessPort => ({
  spawn: (executable, args, options) => port.spawn(executable, args, options).mapErr(withHint),
});
