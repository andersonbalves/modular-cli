import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  initialTranscript,
  reduceTranscript,
  type TranscriptEntry,
  type TranscriptState,
} from "@modular-cli/agent-client";
import { describe, expect, test } from "vitest";

// Recorded Devin 3000.17.20 traffic (task 1.1): every session/update must reach the transcript or be a
// kind the transcript deliberately ignores.
const TRAFFIC = join(import.meta.dirname, "..", "fixtures", "traffic");

/** Lines the extractor wrote that are not JSON-RPC messages (a stray `shell_id` string in two captures). */
const NOT_MESSAGES = new Set(["resume.jsonl:61", "shell.jsonl:62"]);

/** Update kinds the transcript ignores on purpose: status the chat shows elsewhere or not at all. */
const IGNORED_UPDATES = new Set(["session_info_update", "usage_update"]);

interface Line {
  readonly dir: "client->agent" | "agent->client";
  readonly msg: Record<string, unknown>;
}

const textOf = (prompt: unknown): string =>
  Array.isArray(prompt)
    ? prompt
        .map((block) => (block as { text?: unknown }).text)
        .filter((text): text is string => typeof text === "string")
        .join("")
    : "";

/** Short, stable view of an entry: enough to see the transcript's shape without the agent's prose. */
const summary = (entry: TranscriptEntry): string => {
  const e = entry as TranscriptEntry & Record<string, unknown>;
  const parts: string[] = [entry.kind];
  for (const key of ["status", "toolKind", "title"] as const) {
    if (typeof e[key] === "string") parts.push(`${key}=${String(e[key]).slice(0, 60)}`);
  }
  if (typeof e["text"] === "string") parts.push(`text#${(e["text"] as string).length}`);
  return parts.join(" ");
};

const replay = (file: string) => {
  const lines = readFileSync(join(TRAFFIC, file), "utf8").split("\n").filter(Boolean);
  const requests = new Map<unknown, Record<string, unknown>>();
  const skipped: string[] = [];
  const ignored = new Map<string, number>();
  // Like the client's flow: updates before the session is known wait and are delivered once it opens.
  const early: { sessionId: string; update: { sessionUpdate: string } }[] = [];
  let state: TranscriptState = initialTranscript;
  const apply = (params: { sessionId: string; update: { sessionUpdate: string } }) => {
    const before = state;
    state = reduceTranscript(state, { type: "update", ...params });
    if (state === before) {
      const kind = params.update.sessionUpdate;
      ignored.set(kind, (ignored.get(kind) ?? 0) + 1);
    }
  };
  const opened = (sessionId: string, details: Record<string, unknown> = {}) => {
    state = reduceTranscript(state, { type: "opened", sessionId, ...details });
    for (const item of early.splice(0)) if (item.sessionId === sessionId) apply(item);
  };
  lines.forEach((raw, index) => {
    const line = JSON.parse(raw) as Line;
    if (typeof line.msg !== "object" || line.msg === null) {
      skipped.push(`${file}:${index}`);
      return;
    }
    const { msg } = line;
    if (typeof msg["method"] === "string" && msg["id"] !== undefined) requests.set(msg["id"], msg);
    if (line.dir === "client->agent" && msg["method"] === "session/prompt") {
      state = reduceTranscript(state, {
        type: "user",
        text: textOf((msg["params"] as never)["prompt"]),
      });
    }
    const request = msg["method"] === undefined ? requests.get(msg["id"]) : undefined;
    const result = msg["result"] as Record<string, unknown> | undefined;
    if (request?.["method"] === "session/new" && result !== undefined) {
      opened(result["sessionId"] as string, {
        ...((result["modes"] as never) === undefined
          ? {}
          : {
              modes: (result["modes"] as { availableModes: never }).availableModes,
              currentModeId: (result["modes"] as { currentModeId: string }).currentModeId,
            }),
        ...(result["configOptions"] === undefined
          ? {}
          : { configOptions: result["configOptions"] as never }),
      });
    }
    // The client opens a loaded session before asking, so the replayed history lands in it.
    if (line.dir === "client->agent" && msg["method"] === "session/load") {
      opened((msg["params"] as { sessionId: string }).sessionId);
    }
    if (msg["method"] === "session/update") {
      const params = msg["params"] as { sessionId: string; update: { sessionUpdate: string } };
      if (state.sessionId === params.sessionId) apply(params);
      else early.push(params);
    }
  });
  return { state, skipped, ignored };
};

const files = readdirSync(TRAFFIC)
  .filter((name) => name.endsWith(".jsonl"))
  .sort();

describe("REQ-DEVIN-01..05 recorded Devin traffic", () => {
  test("every capture is present", () => {
    expect(files).toEqual([
      "cancel.jsonl",
      "edit-permission.jsonl",
      "mention-send.jsonl",
      "midturn.jsonl",
      "mode-model.jsonl",
      "resume.jsonl",
      "shell.jsonl",
      "start.jsonl",
    ]);
  });

  test.each(files)(
    "%s reaches the transcript, dropping only the listed lines and kinds",
    (file) => {
      const { state, skipped, ignored } = replay(file);
      expect(skipped.every((line) => NOT_MESSAGES.has(line))).toBe(true);
      expect([...ignored.keys()].filter((kind) => !IGNORED_UPDATES.has(kind))).toEqual([]);
      expect(state.sessionId).toBeDefined();
      expect({
        modes: state.modes.map((mode) => mode.id),
        currentModeId: state.currentModeId,
        configOptions: state.configOptions.map((option) => option.id),
        commands: state.commands.length,
        entries: state.entries.map(summary),
      }).toMatchSnapshot();
    },
  );
});
