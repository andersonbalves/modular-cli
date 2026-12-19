import { exampleTypeErrors } from "../../../domain/documentation/reference/examples.ts";
import type { CaptureWorkspace } from "../capture/prepare.ts";

/**
 * Type-check the guide examples against the built `sdk` and `tui-components` of the snapshot, so a
 * guide never shows code that stopped compiling (REQ-GUIDE-02).
 */
export async function checkExamples(workspace: CaptureWorkspace, docs: string): Promise<void> {
  try {
    await workspace.run(
      "pnpm",
      ["exec", "tsc", "-p", "examples/tsconfig.json"],
      docs,
      "examples: type-check",
      180_000,
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const files = exampleTypeErrors(message);
    throw new Error(
      files.length ? `examples: erro de tipo em ${files.join(", ")}\n${message}` : message,
      { cause },
    );
  }
}
