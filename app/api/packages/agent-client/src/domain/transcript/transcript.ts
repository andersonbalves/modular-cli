/** Pure transcript state of one agent session (REQ-AGENT-04). Agent text is kept raw; sanitizing happens at render time. */

export type ToolCallStatus = "pending" | "in_progress" | "completed" | "failed";

export type ToolContent =
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "diff";
      readonly path: string;
      readonly oldText: string | undefined;
      readonly newText: string;
    }
  | { readonly kind: "terminal"; readonly terminalId: string };

export interface PlanItem {
  readonly content: string;
  readonly status: "pending" | "in_progress" | "completed";
  readonly priority: "high" | "medium" | "low";
}

export type TranscriptEntry =
  | { readonly kind: "user"; readonly id: string; readonly text: string }
  | { readonly kind: "agent"; readonly id: string; readonly text: string }
  | { readonly kind: "thought"; readonly id: string; readonly text: string }
  | {
      readonly kind: "toolCall";
      readonly id: string;
      readonly title: string;
      readonly status: ToolCallStatus;
      readonly toolKind: string | undefined;
      readonly content: readonly ToolContent[];
      readonly rawInput: unknown;
      /** Paths the tool call touches, as the agent reported them. */
      readonly locations: readonly string[];
    }
  | { readonly kind: "plan"; readonly id: string; readonly items: readonly PlanItem[] }
  | {
      readonly kind: "notice";
      readonly id: string;
      readonly level: "info" | "warn" | "error";
      readonly text: string;
    };

export interface AgentCommand {
  readonly name: string;
  readonly description: string;
  /** Hint for the argument, when the command takes one. */
  readonly hint: string | undefined;
}

export interface AgentMode {
  readonly id: string;
  readonly name: string;
}

export interface ConfigChoice {
  readonly value: string;
  readonly name: string;
  readonly description: string | undefined;
}

export interface ConfigOption {
  readonly id: string;
  readonly name: string;
  readonly category: string | undefined;
  readonly currentValue: string;
  readonly options: readonly ConfigChoice[];
}

export interface TranscriptState {
  readonly sessionId: string | undefined;
  readonly entries: readonly TranscriptEntry[];
  readonly commands: readonly AgentCommand[];
  readonly modes: readonly AgentMode[];
  readonly currentModeId: string | undefined;
  readonly configOptions: readonly ConfigOption[];
  /** Entries created so far; makes ids unique and the reducer deterministic. */
  readonly seq: number;
  /** Text this client sent that the agent may still echo as `user_message_chunk`. */
  readonly echo?: string;
}

export type TranscriptEvent =
  | {
      readonly type: "opened";
      readonly sessionId: string;
      readonly modes?: readonly AgentMode[];
      readonly currentModeId?: string | undefined;
      readonly configOptions?: readonly ConfigOption[];
    }
  /** Modes and config options that arrive after the session was opened (a loaded session). */
  | {
      readonly type: "details";
      readonly modes?: readonly AgentMode[];
      readonly currentModeId?: string | undefined;
      readonly configOptions?: readonly ConfigOption[];
    }
  | { readonly type: "update"; readonly sessionId: string; readonly update: unknown }
  /** `sent` is the text as it went to the agent when the client rewrote it (mentions). */
  | { readonly type: "user"; readonly text: string; readonly sent?: string }
  | { readonly type: "notice"; readonly level: "info" | "warn" | "error"; readonly text: string };

export const initialTranscript: TranscriptState = {
  sessionId: undefined,
  entries: [],
  commands: [],
  modes: [],
  currentModeId: undefined,
  configOptions: [],
  seq: 0,
};

type Obj = Readonly<Record<string, unknown>>;
const isObj = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const arr = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const decodeContent = (value: unknown): ToolContent | undefined => {
  if (!isObj(value)) return undefined;
  if (value["type"] === "diff") {
    const path = str(value["path"]);
    const newText = str(value["newText"]);
    if (path === undefined || newText === undefined) return undefined;
    return { kind: "diff", path, oldText: str(value["oldText"]), newText };
  }
  if (value["type"] === "terminal") {
    const terminalId = str(value["terminalId"]);
    return terminalId === undefined ? undefined : { kind: "terminal", terminalId };
  }
  if (value["type"] === "content" && isObj(value["content"])) {
    const inner = value["content"];
    const text =
      str(inner["text"]) ?? (isObj(inner["resource"]) ? str(inner["resource"]["text"]) : undefined);
    return text === undefined ? undefined : { kind: "text", text };
  }
  return undefined;
};

const decodeContents = (value: unknown): readonly ToolContent[] | undefined =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const decoded = decodeContent(item);
        return decoded === undefined ? [] : [decoded];
      })
    : undefined;

const STATUSES: readonly string[] = ["pending", "in_progress", "completed", "failed"];
const decodeStatus = (value: unknown): ToolCallStatus | undefined =>
  typeof value === "string" && STATUSES.includes(value) ? (value as ToolCallStatus) : undefined;

const chunkText = (update: Obj): string | undefined => {
  const content = update["content"];
  return isObj(content) && content["type"] === "text" ? str(content["text"]) : undefined;
};

const append = (
  state: TranscriptState,
  kind: "user" | "agent" | "thought",
  text: string,
): TranscriptState => {
  const last = state.entries.at(-1);
  if (last !== undefined && last.kind === kind) {
    return {
      ...state,
      entries: [...state.entries.slice(0, -1), { ...last, text: last.text + text }],
    };
  }
  const entry: TranscriptEntry = { kind, id: `${kind}-${state.seq}`, text };
  return { ...state, entries: [...state.entries, entry], seq: state.seq + 1 };
};

const decodeLocations = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value)
    ? value.flatMap((item) =>
        isObj(item) && typeof item["path"] === "string" ? [item["path"]] : [],
      )
    : undefined;

const upsertToolCall = (state: TranscriptState, update: Obj): TranscriptState => {
  const id = str(update["toolCallId"]);
  if (id === undefined) return state;
  const title = str(update["title"]);
  const status = decodeStatus(update["status"]);
  const content = decodeContents(update["content"]);
  const toolKind = str(update["kind"]);
  const locations = decodeLocations(update["locations"]);
  const index = state.entries.findIndex((entry) => entry.kind === "toolCall" && entry.id === id);
  const current = state.entries[index];
  if (current?.kind === "toolCall") {
    const next: TranscriptEntry = {
      ...current,
      title: title ?? current.title,
      status: status ?? current.status,
      toolKind: toolKind ?? current.toolKind,
      content: content ?? current.content,
      rawInput: "rawInput" in update ? update["rawInput"] : current.rawInput,
      locations: locations ?? current.locations,
    };
    return { ...state, entries: state.entries.map((entry, at) => (at === index ? next : entry)) };
  }
  const entry: TranscriptEntry = {
    kind: "toolCall",
    id,
    title: title ?? "",
    status: status ?? "pending",
    toolKind,
    content: content ?? [],
    rawInput: update["rawInput"],
    locations: locations ?? [],
  };
  return { ...state, entries: [...state.entries, entry], seq: state.seq + 1 };
};

const decodePlan = (update: Obj): readonly PlanItem[] =>
  arr(update["entries"]).flatMap((item) => {
    if (!isObj(item)) return [];
    const content = str(item["content"]);
    if (content === undefined) return [];
    const status =
      item["status"] === "in_progress" || item["status"] === "completed"
        ? item["status"]
        : "pending";
    const priority =
      item["priority"] === "high" || item["priority"] === "low" ? item["priority"] : "medium";
    return [{ content, status, priority }];
  });

const decodeConfig = (value: unknown): readonly ConfigOption[] =>
  arr(value).flatMap((item) => {
    if (!isObj(item)) return [];
    const id = str(item["id"]);
    const name = str(item["name"]);
    const currentValue = str(item["currentValue"]);
    if (id === undefined || name === undefined || currentValue === undefined) return [];
    const options = arr(item["options"]).flatMap((choice): ConfigChoice[] => {
      if (!isObj(choice)) return [];
      const choiceValue = str(choice["value"]);
      const choiceName = str(choice["name"]);
      return choiceValue === undefined || choiceName === undefined
        ? []
        : [{ value: choiceValue, name: choiceName, description: str(choice["description"]) }];
    });
    return [{ id, name, category: str(item["category"]), currentValue, options }];
  });

const decodeCommands = (value: unknown): readonly AgentCommand[] =>
  arr(value).flatMap((item) => {
    if (!isObj(item)) return [];
    const name = str(item["name"]);
    if (name === undefined) return [];
    const input = item["input"];
    return [
      {
        name,
        description: str(item["description"]) ?? "",
        hint: isObj(input) ? str(input["hint"]) : undefined,
      },
    ];
  });

const applyUpdate = (state: TranscriptState, update: unknown): TranscriptState => {
  if (!isObj(update)) return state;
  switch (update["sessionUpdate"]) {
    case "agent_message_chunk": {
      const text = chunkText(update);
      return text === undefined ? state : append(state, "agent", text);
    }
    case "agent_thought_chunk": {
      const text = chunkText(update);
      return text === undefined ? state : append(state, "thought", text);
    }
    case "user_message_chunk": {
      const text = chunkText(update);
      return text === undefined ? state : append(state, "user", text);
    }
    case "tool_call":
    case "tool_call_update":
      return upsertToolCall(state, update);
    case "plan": {
      const items = decodePlan(update);
      const index = state.entries.findIndex((entry) => entry.kind === "plan");
      if (index >= 0) {
        return {
          ...state,
          entries: state.entries.map((entry, at) =>
            at === index ? { kind: "plan", id: entry.id, items } : entry,
          ),
        };
      }
      return {
        ...state,
        entries: [...state.entries, { kind: "plan", id: `plan-${state.seq}`, items }],
        seq: state.seq + 1,
      };
    }
    case "available_commands_update":
      return { ...state, commands: decodeCommands(update["availableCommands"]) };
    case "current_mode_update":
      return { ...state, currentModeId: str(update["currentModeId"]) ?? state.currentModeId };
    case "config_option_update":
      return { ...state, configOptions: decodeConfig(update["configOptions"]) };
    default:
      return state;
  }
};

/**
 * Some agents (Devin) echo the prompt back as `user_message_chunk`; the client already shows it, so
 * chunks matching the text just sent are consumed. Any other update ends the echo window, so a
 * replayed history still builds its user entries.
 */
const withoutEcho = (state: TranscriptState, update: unknown): TranscriptState => {
  const { echo, ...rest } = state;
  if (echo === undefined) return applyUpdate(state, update);
  const text =
    isObj(update) && update["sessionUpdate"] === "user_message_chunk"
      ? chunkText(update)
      : undefined;
  if (text !== undefined) {
    // The last chunk may carry a line break the prompt did not have.
    const left = echo.startsWith(text)
      ? echo.slice(text.length)
      : text.trimEnd() === echo.trimEnd()
        ? ""
        : undefined;
    if (left !== undefined) return left.trim() === "" ? rest : { ...rest, echo: left };
  }
  return applyUpdate(rest, update);
};

/** Folds one event into the transcript. Updates for another session and unknown update kinds change nothing. */
export const reduceTranscript = (
  state: TranscriptState,
  event: TranscriptEvent,
): TranscriptState => {
  switch (event.type) {
    case "opened":
      return {
        ...initialTranscript,
        sessionId: event.sessionId,
        modes: event.modes ?? [],
        currentModeId: event.currentModeId,
        configOptions: event.configOptions ?? [],
      };
    case "details":
      return {
        ...state,
        modes: event.modes ?? state.modes,
        currentModeId: event.currentModeId ?? state.currentModeId,
        configOptions: event.configOptions ?? state.configOptions,
      };
    case "update":
      return state.sessionId !== undefined && event.sessionId === state.sessionId
        ? withoutEcho(state, event.update)
        : state;
    case "user":
      return {
        ...state,
        echo: event.sent ?? event.text,
        entries: [...state.entries, { kind: "user", id: `user-${state.seq}`, text: event.text }],
        seq: state.seq + 1,
      };
    case "notice":
      return {
        ...state,
        entries: [
          ...state.entries,
          { kind: "notice", id: `notice-${state.seq}`, level: event.level, text: event.text },
        ],
        seq: state.seq + 1,
      };
  }
};
