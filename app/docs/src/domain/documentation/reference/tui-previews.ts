import { z } from "zod";
import { isSafe } from "../capture/validation.ts";

export const visualSymbols = [
  "Badge",
  "Collapsible",
  "DataTable",
  "DiffView",
  "Divider",
  "KeyHintBar",
  "Markdown",
  "MultiSelectList",
  "Panel",
  "PromptInput",
  "Row",
  "SelectList",
  "Spinner",
  "Stack",
  "StatusAlert",
  "Text",
  "TextInput",
  "TreeView",
] as const;

const previewSchema = z.array(
  z.object({
    symbol: z.enum(visualSymbols),
    label: z.string().min(1),
    frame: z.string().refine((frame) => frame.trim().length > 0 && isSafe(frame, [])),
    source: z.string().min(1),
  }),
);

export function decodeTuiPreviews(input: unknown) {
  const items = previewSchema.parse(input);
  for (const symbol of visualSymbols) {
    const count = items.filter((item) => item.symbol === symbol).length;
    if (count < (symbol === "DataTable" ? 2 : 1))
      throw new Error(`Prévia obrigatória ausente: ${symbol}`);
  }
  return items;
}
