/** A completion trigger: a character that opens a list (REQ-TUI-12). */
export interface CompletionTrigger {
  /** The character that opens the list, such as `/` or `@`. */
  readonly char: string;
  /**
   * Opens the list only when the character starts the whole text (a slash command).
   *
   * @defaultValue `false`
   */
  readonly atStartOnly?: boolean;
  /** Items for the text typed after the trigger. An aborted `signal` means the answer is no longer wanted. */
  readonly provider: (query: string, signal: AbortSignal) => Promise<readonly CompletionItem[]>;
}

export interface CompletionItem {
  /** Shown in the list. */
  readonly label: string;
  /** Replaces the trigger and the query; the trigger character is part of it. */
  readonly insertText: string;
  /** Muted text after the label, such as a type or a description. */
  readonly detail?: string;
}

/** The trigger under the cursor: where it starts (code points) and the query typed after it. */
export interface ActiveTrigger {
  readonly trigger: CompletionTrigger;
  readonly from: number;
  readonly query: string;
}

/**
 * Finds the trigger whose token ends at `cursor`: the token starts at a trigger character that is at
 * the start of the text or follows whitespace, and holds no whitespace up to the cursor.
 */
export const findActiveTrigger = (
  value: string,
  cursor: number,
  triggers: readonly CompletionTrigger[],
): ActiveTrigger | undefined => {
  const chars = [...value].slice(0, cursor);
  let start = chars.length;
  while (start > 0 && !/\s/.test(chars[start - 1] ?? "")) start -= 1;
  const first = chars[start];
  if (first === undefined) return undefined;
  const trigger = triggers.find(
    (candidate) => candidate.char === first && (candidate.atStartOnly !== true || start === 0),
  );
  return trigger === undefined
    ? undefined
    : { trigger, from: start, query: chars.slice(start + 1).join("") };
};
