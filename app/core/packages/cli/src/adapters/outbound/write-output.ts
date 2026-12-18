import { toEnvelope, type CliError, type HeadlessOutput, type Result } from "@modular-cli/sdk";
import {
  PLAIN_PRESENTATION,
  renderFailure,
  renderSuccess,
  type Presentation,
} from "../../domain/render-human.js";

export interface Writers {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

/**
 * Writes one outcome: `--json` produces exactly one envelope on stdout; otherwise human output on
 * stdout (success) or stderr (failure) (REQ-CMD-06/07).
 */
export const writeOutcome = (
  writers: Writers,
  result: Result<HeadlessOutput, CliError>,
  source: string,
  json: boolean,
  presentation: Presentation = PLAIN_PRESENTATION,
): void => {
  if (json) {
    writers.stdout(`${JSON.stringify(toEnvelope(result, source))}\n`);
    return;
  }
  if (result.isOk()) writers.stdout(renderSuccess(result.value, presentation));
  else writers.stderr(renderFailure(result.error));
};
