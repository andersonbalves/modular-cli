import type { CommandNode } from "@modular-cli/engine";

/** What the shell hands the group selector TUI (loaded lazily by the caller of `createCli`). */
export interface GroupSelectorRequest {
  readonly path: readonly string[];
  readonly tree: readonly CommandNode[];
  readonly theme: string;
  /** Runs the chosen command path through the normal headless/TUI flow; resolves with its exit code. */
  readonly runPath: (path: readonly string[]) => Promise<number>;
}
