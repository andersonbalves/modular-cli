import { err, ok, type Result } from "neverthrow";
import { gifFileName } from "./gif-size.ts";

/**
 * Every catalog component has a GIF and every GIF has a component (REQ-GIF-05). Only names are
 * compared: `agg` may encode the same cast to different bytes, so content is never checked.
 */
export function checkMediaCompleteness(
  components: readonly string[],
  files: readonly string[],
): Result<void, string> {
  const wanted = new Set(components.map(gifFileName));
  const present = new Set(files.filter((name) => name.endsWith(".gif")));
  const missing = [...wanted].filter((name) => !present.has(name)).sort();
  const orphan = [...present].filter((name) => !wanted.has(name)).sort();
  if (missing.length === 0 && orphan.length === 0) return ok(undefined);
  const lines = [
    ...(missing.length ? [`faltam GIFs em docs/media/components: ${missing.join(", ")}`] : []),
    ...(orphan.length ? [`GIFs sem componente no catálogo: ${orphan.join(", ")}`] : []),
    "regenere com task docs:gifs",
  ];
  return err(lines.join("; "));
}
