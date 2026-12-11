import { ResultAsync, err as errOf, ok as okOf, sdkErrors, type CliError } from "@modular-cli/sdk";
import { useCallback } from "react";
import { useKeymapSignal } from "./KeymapProvider.js";

export interface CancelableAction {
  /** Aborted when the user presses `ctrl+c`. Pass it to `fetch`, timers and other cancelable work. */
  readonly signal: AbortSignal;
  /**
   * Runs `work`; resolves to `Err` `CANCELLED/OPERATION_CANCELLED` when the user cancelled, whatever
   * `work` returned or threw, and to `INTERNAL/UNEXPECTED_FAILURE` for any other throw.
   */
  readonly run: <T>(work: (signal: AbortSignal) => Promise<T>) => ResultAsync<T, CliError>;
}

export const useCancelableAction = (addonId = "addon"): CancelableAction => {
  const signal = useKeymapSignal();
  const run = useCallback(
    <T>(work: (signal: AbortSignal) => Promise<T>): ResultAsync<T, CliError> =>
      new ResultAsync(
        (async () => {
          try {
            const value = await work(signal);
            return signal.aborted ? errOf(sdkErrors.operationCancelled()) : okOf(value);
          } catch (cause) {
            return errOf(
              signal.aborted
                ? sdkErrors.operationCancelled()
                : sdkErrors.unexpectedFailure(addonId, cause),
            );
          }
        })(),
      ),
    [signal, addonId],
  );
  return { signal, run };
};
