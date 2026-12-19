import type { OpenChoice } from "@modular-cli/agent-client";
import {
  err,
  ok,
  sdkErrors,
  type CliError,
  type CommandInput,
  type Result,
} from "@modular-cli/sdk";

/** How `devin` starts Devin and opens the chat (REQ-DEVIN-02, REQ-DEVIN-03). */
export interface ChatPlan {
  readonly start: {
    readonly executable: "devin";
    readonly args: readonly string[];
    readonly path?: string;
  };
  readonly open: OpenChoice;
  readonly initialPrompt?: string;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

/** Reads the command line and the `binaryPath` setting; fails before any process starts. */
export const planChat = (input: CommandInput, binaryPath: unknown): Result<ChatPlan, CliError> => {
  const resume = input.options["resume"];
  const continuing = input.options["continue"] === true;
  if (continuing && resume !== undefined) {
    return err(sdkErrors.invalidArgument("--continue e --resume não podem ser usados juntos"));
  }
  const open: OpenChoice =
    resume === true
      ? { kind: "pick" }
      : text(resume) !== undefined
        ? { kind: "load", sessionId: text(resume)! }
        : continuing
          ? { kind: "continue" }
          : { kind: "new" };
  const words = input.args["prompt"];
  const prompt = text(Array.isArray(words) ? words.join(" ") : words);
  const model = text(input.options["model"]);
  const path = text(binaryPath);
  return ok({
    start: {
      executable: "devin",
      args: ["acp", ...(model === undefined ? [] : ["--model", model])],
      ...(path === undefined ? {} : { path }),
    },
    open,
    ...(prompt === undefined ? {} : { initialPrompt: prompt }),
  });
};
