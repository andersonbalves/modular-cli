import type { AgentMode, ConfigOption } from "../../domain/transcript/transcript.js";
import { reduceTranscript, initialTranscript } from "../../domain/transcript/transcript.js";

type Obj = Readonly<Record<string, unknown>>;
const isObj = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Config options of a `session/new` or `session/load` response, decoded like the live updates. */
export const decodeConfigOptions = (value: unknown): readonly ConfigOption[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const state = reduceTranscript(
    reduceTranscript(initialTranscript, { type: "opened", sessionId: "x" }),
    {
      type: "update",
      sessionId: "x",
      update: { sessionUpdate: "config_option_update", configOptions: value },
    },
  );
  return state.configOptions;
};

/** The modes block of a session response. */
export const decodeModes = (
  value: unknown,
): { modes: readonly AgentMode[]; currentModeId: string | undefined } | undefined => {
  if (!isObj(value) || !Array.isArray(value["availableModes"])) return undefined;
  const modes = value["availableModes"].flatMap((mode): AgentMode[] =>
    isObj(mode) && typeof mode["id"] === "string" && typeof mode["name"] === "string"
      ? [{ id: mode["id"], name: mode["name"] }]
      : [],
  );
  const current = value["currentModeId"];
  return { modes, currentModeId: typeof current === "string" ? current : undefined };
};
