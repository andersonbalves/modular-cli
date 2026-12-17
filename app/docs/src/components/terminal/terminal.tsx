import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { codeToHtml } from "shiki";
import { isSafe } from "../../domain/documentation/capture/validation.ts";
import { CopyCommand } from "./terminal-controls";
import { Replay } from "./terminal-replay";

const examples = {
  "hello-say": { command: "modular-cli hello say Ana", mode: "static" },
  "hello-ask": { command: "modular-cli hello ask", mode: "replay" },
} as const;
type ExampleId = keyof typeof examples;

async function asset(name: string): Promise<string> {
  try {
    return await readFile(join(process.cwd(), "generated", name), "utf8");
  } catch {
    throw new Error(
      `Missing validated terminal capture ${name}; run task docs:capture before building.`,
    );
  }
}

/** Read validated, freshly generated examples during static export. */
export async function Terminal({ id }: { id: ExampleId }) {
  if (!(id in examples)) throw new Error(`Unknown terminal example: ${id}`);
  const example = examples[id];
  const command = example.command;
  if (example.mode === "static") {
    const output = await asset(`${id}.ansi`);
    if (!isSafe(output, [])) throw new Error(`Unsafe terminal capture: ${id}`);
    const html = await codeToHtml(output, {
      lang: "ansi",
      themes: { light: "catppuccin-latte", dark: "catppuccin-mocha" },
    });
    return (
      <figure className="terminal-example">
        <figcaption>
          <code>{command}</code>
          <CopyCommand command={command} />
        </figcaption>
        <div
          className="terminal-output"
          aria-label="Saída do comando"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </figure>
    );
  }
  const cast = await asset(`${id}.cast`);
  const transcript = await asset(`${id}.transcript.txt`);
  if (!isSafe(transcript, [])) throw new Error(`Unsafe terminal transcript: ${id}`);
  return (
    <figure className="terminal-example">
      <figcaption>
        <code>{command}</code>
        <CopyCommand command={command} />
      </figcaption>
      <Replay cast={cast} />
      <details>
        <summary>Transcrição da sessão</summary>
        <pre>{transcript}</pre>
      </details>
    </figure>
  );
}
