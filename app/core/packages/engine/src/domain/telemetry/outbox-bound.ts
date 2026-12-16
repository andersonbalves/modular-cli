/** A file in `outbox/`, as the shell lists it. */
export interface OutboxFile {
  readonly name: string;
  readonly size: number;
}

export interface OutboxWritePlan {
  /** False when the new file alone is larger than the limit. */
  readonly write: boolean;
  /** Names to delete, oldest first. */
  readonly remove: readonly string[];
}

/** Sorts chronologically as plain text: zero-padded epoch milliseconds, then the process id. */
export const outboxFileName = (nowMs: number, pid: number): string =>
  `${String(nowMs).padStart(13, "0")}-${pid}.jsonl`;

/**
 * Keeps `outbox/` within the policy limit (REQ-TEL-02): deletes the oldest files first until the
 * new file fits. A new file larger than the limit is not written at all.
 */
export const planOutboxWrite = (
  existing: readonly OutboxFile[],
  newSize: number,
  limitBytes: number,
): OutboxWritePlan => {
  const oldestFirst = [...existing].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  if (newSize > limitBytes) return { write: false, remove: oldestFirst.map((file) => file.name) };
  let total = oldestFirst.reduce((sum, file) => sum + file.size, 0) + newSize;
  const remove: string[] = [];
  for (const file of oldestFirst) {
    if (total <= limitBytes) break;
    remove.push(file.name);
    total -= file.size;
  }
  return { write: true, remove };
};
