import type { CliError, Result } from "@modular-cli/sdk";
import type { ConsentPreview, PreparedOperation } from "@modular-cli/module-api";
import {
  reserve,
  type HandleEvent,
  type HandleState,
} from "../../domain/install/prepared-handle.js";
import type { CleanupFailure } from "./abort-prepared.js";
import type { AddonLifecycleDeps, PreparedAddonTransaction } from "./flows/prepare/prepare.flow.js";

export type AbortPrepared = typeof import("./abort-prepared.js").abortPrepared;

/** What a prepared operation owns until it is committed or cleaned up. */
export interface HandleOwnership {
  readonly transaction: PreparedAddonTransaction;
  /** Dependencies prepare already resolved; commit never resolves them again. */
  readonly deps: AddonLifecycleDeps;
  /** Resolved before the transaction acquired anything, so it works when the commit flow does not. */
  readonly abort: AbortPrepared;
}

export interface HandleEntry extends HandleOwnership {
  readonly ownerId: string;
  state: HandleState;
  cleanup?: Promise<readonly CleanupFailure[]>;
}

const previewOf = (tx: PreparedAddonTransaction): readonly ConsentPreview[] =>
  tx.items.map((item) => ({
    packageName: item.packageName,
    version: item.version,
    trustTier: item.trustTier,
    origin: item.origin,
    ...(item.resolvedHost === undefined ? {} : { resolvedHost: item.resolvedHost }),
    declared: item.declared,
    effective: item.effective,
    ceiling: item.ceiling,
    existingGrant: item.existingGrant,
    existingSpawnGrant: item.existingSpawnGrant,
    requiresConsent: item.requiresConsent,
  }));

/**
 * Shared command-scoped registry of two-phase `PreparedOperation` handles (D9, REQ-MOD-05/06):
 * one id sequence, command ownership, single-use claims and a cleanup that runs at most once.
 */
export interface PreparedHandleRegistry {
  register(ownerId: string, ownership: HandleOwnership): PreparedOperation;
  /** Claims the handle synchronously: no `await` may separate the decision from the new state. */
  claim(id: string, ownerId: string, event: HandleEvent): Result<HandleEntry | undefined, CliError>;
  get(id: string): HandleEntry | undefined;
  /** Runs the cleanup once; every later caller awaits that same run. */
  cleanupOnce(entry: HandleEntry): Promise<readonly CleanupFailure[]>;
  /** Aborts every open handle of the owner. Never rejects. */
  cleanupOwner(ownerId: string): Promise<void>;
}

export const createPreparedHandleRegistry = (): PreparedHandleRegistry => {
  const handles = new Map<string, HandleEntry>();
  let sequence = 0;

  const claim: PreparedHandleRegistry["claim"] = (id, ownerId, event) => {
    const entry = handles.get(id);
    return reserve(id, entry, ownerId, event).map((transition) => {
      if (transition.kind === "noop" || entry === undefined) return undefined;
      entry.state = transition.state;
      return entry;
    });
  };

  const cleanupOnce: PreparedHandleRegistry["cleanupOnce"] = (entry) =>
    (entry.cleanup ??= entry.abort(entry.transaction));

  return {
    register(ownerId, ownership) {
      sequence += 1;
      const id = `prep-${sequence}`;
      handles.set(id, { ownerId, state: "open", ...ownership });
      return {
        id,
        operation: ownership.transaction.operation,
        previews: previewOf(ownership.transaction),
      };
    },
    claim,
    get: (id) => handles.get(id),
    cleanupOnce,
    async cleanupOwner(ownerId) {
      const cleanups: Promise<unknown>[] = [];
      for (const [id, entry] of handles) {
        if (entry.ownerId !== ownerId) continue;
        const claimed = claim(id, ownerId, "abort");
        if (claimed.isOk() && claimed.value !== undefined) void cleanupOnce(claimed.value);
        // Never rejects: a cleanup failure must not mask the outcome of the command.
        if (entry.cleanup !== undefined) cleanups.push(entry.cleanup);
      }
      await Promise.allSettled(cleanups);
    },
  };
};
