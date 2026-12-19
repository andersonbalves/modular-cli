import { kebabName } from "../reference/sdk-vocabulary.ts";
import { BLOCK_ANCHORS, ERROR_DEMOS } from "./scenario.ts";

/** What the page shows for one captured scenario: its command line and where the output is. */
export type ResponseExample = Readonly<{
  command: string;
  mode: "static";
  stream?: "stderr";
  exitCode?: number;
}>;

/** One example per scenario of `scenarios/respostas.yaml`, keyed by the scenario id (REQ-DOC-10). */
export const responseExamples = (): Readonly<Record<string, ResponseExample>> =>
  Object.fromEntries([
    ...Object.keys(BLOCK_ANCHORS).map((kind) => [
      `blocks-${kebabName(kind)}`,
      { command: `modular-cli showcase blocks --kind ${kind}`, mode: "static" } as ResponseExample,
    ]),
    ...Object.entries({
      "blocks-status-json": ["--kind status --json", undefined],
      "blocks-invalid": ["--kind nope", 2],
      "blocks-invalid-json": ["--kind nope --json", 2],
    } as const).map(([id, [args, exitCode]]) => [
      id,
      {
        command: `modular-cli showcase blocks ${args}`,
        mode: "static",
        ...(id === "blocks-invalid" ? { stream: "stderr" } : {}),
        ...(exitCode === undefined ? {} : { exitCode }),
      } as ResponseExample,
    ]),
    ...ERROR_DEMOS.flatMap(([category, , exitCode]) => {
      const command = `modular-cli showcase errors --category ${category}`;
      return [
        [`errors-${category}`, { command, mode: "static", stream: "stderr", exitCode }],
        [`errors-${category}-json`, { command: `${command} --json`, mode: "static", exitCode }],
      ] as [string, ResponseExample][];
    }),
  ]);
