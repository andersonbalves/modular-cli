/** Recovery operations are safe to repeat after interruption at any step. */
export type JournalResolution =
  | { readonly action: "complete"; readonly generation: number }
  | { readonly action: "discard"; readonly generation: number };

export const resolveJournal = (current: number | undefined, target: number): JournalResolution => ({
  action: current === target ? "complete" : "discard",
  generation: target,
});
