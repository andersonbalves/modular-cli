import { Replay } from "../terminal/terminal-replay";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { z } from "zod";
import { isSafe } from "../../domain/documentation/capture/validation";

const previews = z
  .array(
    z.object({
      symbol: z.string().min(1),
      label: z.string().min(1),
      frame: z
        .string()
        .min(1)
        .refine((frame) => isSafe(frame, [])),
      source: z.string().min(1),
    }),
  )
  .min(1);

const loadPreviews = cache(async () => {
  const file = join(process.cwd(), "generated", "tui-previews.json");
  try {
    return previews.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (cause) {
    throw new Error(`Prévia Ink ausente ou inválida em ${file}`, { cause });
  }
});

export async function TuiPreviews({ symbol }: { symbol: string }) {
  const examples = (await loadPreviews()).filter((item) => item.symbol === symbol);
  if (!examples.length) return null;
  const recordings =
    symbol === "SelectList"
      ? await Promise.all(
          ["cast", "transcript.txt", "source.txt"].map((suffix) =>
            readFile(join(process.cwd(), "generated", `select-list.${suffix}`), "utf8"),
          ),
        )
      : undefined;
  if (recordings?.some((content) => !content.trim() || !isSafe(content, [])))
    throw new Error("Gravação SelectList inválida");
  return (
    <section>
      <h2>Prévias no terminal</h2>
      {recordings && (
        <figure>
          <figcaption>Selecionar um item com o teclado</figcaption>
          <p>Use as setas para mudar a opção destacada e Enter para confirmar.</p>
          <Replay cast={recordings[0]!} />
          <details>
            <summary>Transcrição da sessão</summary>
            <pre>{recordings[1]}</pre>
          </details>
          <details>
            <summary>Código da sessão</summary>
            <pre>{recordings[2]}</pre>
          </details>
        </figure>
      )}
      {examples.map(({ label, frame, source }) => (
        <figure key={label}>
          <figcaption>{label}</figcaption>
          <pre className="terminal-output">{frame}</pre>
          <details>
            <summary>Código do exemplo</summary>
            <pre>{source}</pre>
          </details>
        </figure>
      ))}
    </section>
  );
}
