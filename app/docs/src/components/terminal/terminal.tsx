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
      <figure className="terminal-example not-prose">
        <TerminalBar command={command} />
        <div className="terminal-body">
          <Prompt command={command} />
          <div
            className="terminal-output"
            aria-label="Saída do comando"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </figure>
    );
  }
  const cast = await asset(`${id}.cast`);
  const transcript = await asset(`${id}.transcript.txt`);
  if (!isSafe(transcript, [])) throw new Error(`Unsafe terminal transcript: ${id}`);
  return (
    <figure className="terminal-example not-prose">
      <TerminalBar command={command} />
      <div className="terminal-body">
        <Prompt command={command} />
        <Replay cast={cast} />
      </div>
      <details className="terminal-transcript">
        <summary>Transcrição da sessão</summary>
        <pre>{transcript}</pre>
      </details>
    </figure>
  );
}

function TerminalBar({ command }: { command: string }) {
  return (
    <figcaption className="terminal-bar">
      <span className="terminal-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="terminal-title">Terminal</span>
      <CopyCommand command={command} />
    </figcaption>
  );
}

function Prompt({ command }: { command: string }) {
  return (
    <div className="terminal-command">
      <span className="prompt" aria-hidden="true">
        ${" "}
      </span>
      <code>{command}</code>
    </div>
  );
}
