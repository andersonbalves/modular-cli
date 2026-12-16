import { exitCodeOf, type CliError } from "@modular-cli/sdk";
import { greet } from "../domain/greeting.js";

export type AskState =
  | { readonly status: "editing"; readonly error?: CliError }
  | { readonly status: "done"; readonly greeting: string };

export const submitName = (raw: unknown): AskState =>
  greet(raw).match<AskState>(
    ({ greeting }) => ({ status: "done", greeting }),
    (error) => ({ status: "editing", error }),
  );

export const initialAskState = (raw: unknown): AskState =>
  raw === undefined ? { status: "editing" } : submitName(raw);

export const askExitCode = (state: AskState): number =>
  state.status === "editing" && state.error !== undefined ? exitCodeOf(state.error) : 0;
