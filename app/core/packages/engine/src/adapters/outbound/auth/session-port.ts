import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { cliError, err, ok, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import type { SessionInfo, SessionPort, SessionStatus } from "@modular-cli/module-api";
import type { Policy } from "../../../domain/policy/policy.js";
import { createHeadlessBrowser, createOpenBrowser } from "./auth-browser.js";
import { withAuthLock } from "./auth-lock.js";
import type { LockMetadata } from "../filesystem/lock-file.js";
import { createTokenStore, type StoredTokens } from "./token-store.js";

export const createSessionPort = (
  options: Readonly<{
    root: string;
    identity: Policy["identity"];
    signal: AbortSignal;
    writeStderr: (text: string) => void;
    lockMetadata?: (command: string) => LockMetadata;
  }>,
): SessionPort => {
  const store = createTokenStore(options.root);
  const info = (t: StoredTokens): SessionInfo => ({
    userId: t.claims.sub,
    userName: t.claims.name,
    scopes: [...t.scopes],
    expiresAt: t.expiresAt,
  });
  const lock = <T>(fn: () => Promise<T>) =>
    withAuthLock(
      options.root,
      options.lockMetadata?.("auth") ?? {
        pid: process.pid,
        hostname: hostname(),
        startedAt: new Date().toISOString(),
        command: "auth",
      },
      options.signal,
      fn,
    );
  const run = <T>(work: () => Promise<Result<T, CliError>>) =>
    new ResultAsync(
      work().catch((cause: unknown) =>
        err(
          options.signal.aborted
            ? cliError.cancelled()
            : cliError.internal("AUTH_STORAGE_FAILED", "Não foi possível acessar a sessão.", {
                cause,
              }),
        ),
      ),
    );
  return {
    login: () =>
      run(async () => {
        const [{ loginFlow }, { listenForAuthCallback }] = await Promise.all([
          import("../../../application/auth/login/login.flow.js"),
          import("./auth-loopback.js"),
        ]);
        const result = await loginFlow(
          {
            identity: options.identity,
            randomBytes: () => randomBytes(32),
            now: Date.now,
            fetcher: fetch,
            listen: listenForAuthCallback,
            browser:
              options.identity.browser === "headless"
                ? createHeadlessBrowser()
                : createOpenBrowser(options.writeStderr),
            save: store.write,
            withAuthLock: lock,
          },
          options.signal,
        );
        if (result.isErr()) return err(result.error);
        const tokens = await store.read();
        return tokens
          ? ok(info(tokens))
          : err(cliError.internal("AUTH_STORAGE_FAILED", "Não foi possível acessar a sessão."));
      }),
    logout: () =>
      run(() =>
        lock(async () => {
          const existing = await store.read();
          await store.delete();
          return ok(existing !== null);
        }),
      ),
    status: () =>
      run(async (): Promise<Result<SessionStatus, CliError>> => {
        const tokens = await store.read();
        return ok(tokens ? { authenticated: true, ...info(tokens) } : { authenticated: false });
      }),
  };
};
