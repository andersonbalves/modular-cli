import { ResultAsync, type AuthPort, type CliError, type Result } from "@modular-cli/sdk";
import type { Policy } from "../../../domain/policy/policy.js";
import type { LockMetadata } from "../filesystem/lock-file.js";

export const createLazyAuthBroker = (
  options: Readonly<{
    root: string;
    identity: Policy["identity"];
    granted: boolean;
    signal: AbortSignal;
    onDenied: () => void;
    lockMetadata?: (command: string) => LockMetadata;
  }>,
): AuthPort => {
  let loaded: Promise<AuthPort> | undefined;
  const get = (): Promise<AuthPort> =>
    (loaded ??= (async () => {
      const [{ createAuthBroker }, { createTokenStore }, { withAuthLock }, { refreshFlow }] =
        await Promise.all([
          import("./auth-broker.js"),
          import("./token-store.js"),
          import("./auth-lock.js"),
          import("../../../application/auth/refresh/refresh.flow.js"),
        ]);
      const store = createTokenStore(options.root);
      return createAuthBroker({
        granted: options.granted,
        audiences: options.identity.audiences,
        read: store.read,
        fetcher: fetch,
        signal: options.signal,
        onDenied: options.onDenied,
        refresh: async (reason, signal) => {
          const { hostname } = await import("node:os");
          const metadata = options.lockMetadata?.("auth") ?? {
            pid: process.pid,
            hostname: hostname(),
            startedAt: new Date().toISOString(),
            command: "auth",
          };
          return refreshFlow(
            {
              issuer: options.identity.issuer,
              clientId: options.identity.clientId,
              now: Date.now,
              fetcher: fetch,
              store,
              withAuthLock: (operation) => withAuthLock(options.root, metadata, signal, operation),
            },
            reason,
            signal,
          );
        },
      });
    })());
  const run = <T>(
    fn: (port: AuthPort) => PromiseLike<Result<T, CliError>>,
  ): ResultAsync<T, CliError> => new ResultAsync(get().then((port) => fn(port)));
  return {
    getSession: () => run((port) => port.getSession()),
    requireSession: (requirement) => run((port) => port.requireSession(requirement)),
    withSession: (fn, requirement) => run((port) => port.withSession(fn, requirement)),
    fetch: (input, init) => run((port) => port.fetch(input, init)),
  };
};
