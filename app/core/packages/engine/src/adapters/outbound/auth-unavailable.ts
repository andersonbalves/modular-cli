import { errAsync, sdkErrors, type AuthPort, type CliError } from "@modular-cli/sdk";

/**
 * `AuthPort` until the auth broker exists (REQ-EXEC-05): every method fails with
 * `AUTH/CAPABILITY_DENIED` when the addon lacks `auth`, and `AUTH/NO_SESSION` otherwise.
 */
export const createAuthUnavailable = (
  hasAuth: boolean,
  onDenied: () => void = () => undefined,
): AuthPort => {
  const failure = (): CliError => {
    if (!hasAuth) onDenied();
    return hasAuth ? sdkErrors.noSession() : sdkErrors.capabilityDenied();
  };
  return {
    getSession: () => errAsync(failure()),
    requireSession: () => errAsync(failure()),
    withSession: () => errAsync(failure()),
    fetch: () => errAsync(failure()),
  };
};
