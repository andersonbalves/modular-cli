import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { parseOutbox } from "../../../domain/telemetry/outbox-record.js";
import { toOtlp } from "../../../domain/telemetry/otlp-mapping.js";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../filesystem/lock-file.js";

export const WORKER_LOCK = "telemetry-worker.lock";

const DEFAULT_BUDGET_MS = 120_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_INITIAL_BACKOFF_MS = 1_000;
const DEFAULT_MAX_BACKOFF_MS = 60_000;
/** The collector will never accept this payload: retrying only wastes the budget. */
const NEVER_ACCEPTED = new Set([400, 413, 422]);

export interface TelemetryWorkerOptions {
  readonly outboxDir: string;
  readonly locksDir: string;
  /** OTLP/HTTP base URL from the policy, without a trailing slash. */
  readonly endpoint: string;
  readonly fetch: typeof fetch;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly lockMetadata: LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly budgetMs?: number;
  readonly requestTimeoutMs?: number;
  readonly initialBackoffMs?: number;
  readonly maxBackoffMs?: number;
}

export type TelemetryWorkerResult =
  /** Another worker holds the lock. */
  | { readonly kind: "busy" }
  | { readonly kind: "drained"; readonly sent: number }
  /** Time budget spent: the remaining files stay for a later worker. */
  | { readonly kind: "budget"; readonly sent: number; readonly remaining: number };

type Attempt = "ok" | "retry" | "never";

const post = async (
  options: TelemetryWorkerOptions,
  path: string,
  body: unknown,
): Promise<Attempt> => {
  try {
    const response = await options.fetch(`${options.endpoint}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    if (response.status >= 200 && response.status < 300) return "ok";
    return NEVER_ACCEPTED.has(response.status) ? "never" : "retry";
  } catch {
    return "retry";
  }
};

const outboxFiles = async (directory: string): Promise<string[]> =>
  (await readdir(directory).catch(() => [] as string[]))
    .filter((name) => name.endsWith(".jsonl"))
    .sort();

/**
 * The telemetry worker (REQ-TEL-06, ADR 0005): under the `telemetry-worker` lock it exports outbox
 * files oldest first as OTLP/HTTP, deleting one only after the collector answered 2xx, retrying
 * with exponential backoff, and giving up for this run when the time budget is spent.
 */
export const runTelemetryWorker = async (
  options: TelemetryWorkerOptions,
): Promise<TelemetryWorkerResult> => {
  const lock = await takeLock(join(options.locksDir, WORKER_LOCK), options.lockMetadata, {
    ...(options.filesystemSafe === undefined ? {} : { filesystemSafe: options.filesystemSafe }),
  });
  if (lock.isErr()) return { kind: "busy" };

  const initialBackoff = options.initialBackoffMs ?? DEFAULT_INITIAL_BACKOFF_MS;
  const maxBackoff = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
  const budget = options.budgetMs ?? DEFAULT_BUDGET_MS;
  const started = options.now();
  const skipped = new Set<string>();
  let backoff = initialBackoff;
  let sent = 0;
  let current: { name: string; delivered: Set<string> } | undefined;

  try {
    for (;;) {
      const names = (await outboxFiles(options.outboxDir)).filter((name) => !skipped.has(name));
      const name = names[0];
      if (name === undefined) return { kind: "drained", sent };
      if (current?.name !== name) current = { name, delivered: new Set() };

      const text = await readFile(join(options.outboxDir, name), "utf8").catch(() => undefined);
      if (text === undefined) {
        skipped.add(name);
        continue;
      }
      const payload = toOtlp(parseOutbox(text));
      const parts = [
        ...(payload.traces === undefined ? [] : [{ path: "/v1/traces", body: payload.traces }]),
        ...(payload.logs === undefined ? [] : [{ path: "/v1/logs", body: payload.logs }]),
      ];

      let outcome: Attempt = "ok";
      for (const part of parts) {
        if (current.delivered.has(part.path)) continue;
        outcome = await post(options, part.path, part.body);
        if (outcome !== "ok") break;
        current.delivered.add(part.path);
      }

      if (outcome === "ok") {
        await rm(join(options.outboxDir, name), { force: true });
        sent += 1;
        backoff = initialBackoff;
        continue;
      }
      if (outcome === "never") {
        skipped.add(name);
        continue;
      }
      if (options.now() - started + backoff > budget) {
        return { kind: "budget", sent, remaining: names.length };
      }
      await options.sleep(backoff);
      backoff = Math.min(backoff * 2, maxBackoff);
    }
  } finally {
    await lock.value.release().catch(() => undefined);
  }
};
