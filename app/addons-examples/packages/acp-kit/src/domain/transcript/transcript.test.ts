import { describe, expect, test } from "vitest";
import {
  initialTranscript,
  reduceTranscript,
  type TranscriptEvent,
  type TranscriptState,
} from "./transcript.js";

const open = (): TranscriptState =>
  reduceTranscript(initialTranscript, { type: "opened", sessionId: "s1" });
const update = (u: unknown, sessionId = "s1"): TranscriptEvent => ({
  type: "update",
  sessionId,
  update: u,
});
const chunk = (kind: string, text: string) => ({
  sessionUpdate: kind,
  content: { type: "text", text },
});
const run = (events: readonly TranscriptEvent[], from = open()) =>
  events.reduce(reduceTranscript, from);

describe("REQ-AGENT-04 transcript", () => {
  test("streaming message: chunks append to one agent entry", () => {
    const state = run([
      update(chunk("agent_message_chunk", "Ol")),
      update(chunk("agent_message_chunk", "á")),
      update(chunk("agent_message_chunk", " mundo")),
    ]);
    expect(state.entries).toEqual([{ kind: "agent", id: "agent-0", text: "Olá mundo" }]);
  });

  test("a thought, then a message, are separate entries; a tool call between splits messages", () => {
    const state = run([
      update(chunk("agent_thought_chunk", "hm")),
      update(chunk("agent_message_chunk", "a")),
      update({ sessionUpdate: "tool_call", toolCallId: "t1", title: "Lê" }),
      update(chunk("agent_message_chunk", "b")),
    ]);
    expect(state.entries.map((entry) => entry.kind)).toEqual([
      "thought",
      "agent",
      "toolCall",
      "agent",
    ]);
  });

  test("tool call created pending then updated to completed with a diff", () => {
    const state = run([
      update({
        sessionUpdate: "tool_call",
        toolCallId: "t1",
        title: "Edita",
        status: "pending",
        kind: "edit",
      }),
      update({
        sessionUpdate: "tool_call_update",
        toolCallId: "t1",
        status: "completed",
        content: [{ type: "diff", path: "a.ts", oldText: "x", newText: "y" }],
      }),
    ]);
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]).toMatchObject({
      kind: "toolCall",
      id: "t1",
      title: "Edita",
      status: "completed",
      toolKind: "edit",
      content: [{ kind: "diff", path: "a.ts", oldText: "x", newText: "y" }],
    });
  });

  test("an update for an unknown tool call creates it from the fields present", () => {
    const state = run([
      update({ sessionUpdate: "tool_call_update", toolCallId: "t9", status: "failed" }),
    ]);
    expect(state.entries[0]).toMatchObject({
      kind: "toolCall",
      id: "t9",
      status: "failed",
      title: "",
    });
  });

  test("shell output text and resource text become text content", () => {
    const state = run([
      update({
        sessionUpdate: "tool_call_update",
        toolCallId: "t1",
        content: [
          { type: "content", content: { type: "text", text: "saída" } },
          {
            type: "content",
            content: { type: "resource", resource: { text: "git status", uri: "tool://preview" } },
          },
        ],
      }),
    ]);
    expect(state.entries[0]).toMatchObject({
      content: [
        { kind: "text", text: "saída" },
        { kind: "text", text: "git status" },
      ],
    });
  });

  test("a plan replaces the previous plan", () => {
    const state = run([
      update({
        sessionUpdate: "plan",
        entries: [{ content: "a", status: "pending", priority: "high" }],
      }),
      update({
        sessionUpdate: "plan",
        entries: [{ content: "b", status: "completed", priority: "low" }],
      }),
    ]);
    expect(state.entries).toEqual([
      {
        kind: "plan",
        id: "plan-0",
        items: [{ content: "b", status: "completed", priority: "low" }],
      },
    ]);
  });

  test("commands, mode and config options replace their lists", () => {
    const state = run([
      update({
        sessionUpdate: "available_commands_update",
        availableCommands: [{ name: "a", description: "x" }],
      }),
      update({
        sessionUpdate: "available_commands_update",
        availableCommands: [{ name: "b", description: "y", input: { hint: "[x]" } }],
      }),
      update({ sessionUpdate: "current_mode_update", currentModeId: "plan" }),
      update({
        sessionUpdate: "config_option_update",
        configOptions: [
          {
            id: "model",
            name: "Model",
            category: "model",
            type: "select",
            currentValue: "m1",
            options: [{ value: "m1", name: "M1" }],
          },
        ],
      }),
    ]);
    expect(state.commands).toEqual([{ name: "b", description: "y", hint: "[x]" }]);
    expect(state.currentModeId).toBe("plan");
    expect(state.configOptions[0]).toMatchObject({
      id: "model",
      currentValue: "m1",
      options: [{ value: "m1", name: "M1" }],
    });
  });

  test("updates for another session and unknown kinds are ignored", () => {
    const base = open();
    expect(reduceTranscript(base, update(chunk("agent_message_chunk", "x"), "other"))).toBe(base);
    expect(reduceTranscript(base, update({ sessionUpdate: "something_new" }))).toBe(base);
    expect(reduceTranscript(base, update("not an object"))).toBe(base);
    expect(
      reduceTranscript(base, update(chunk("agent_message_chunk", 5 as unknown as string))),
    ).toBe(base);
  });

  test("local user text and notices become entries; opening resets everything", () => {
    const state = run([
      { type: "user", text: "oi" },
      { type: "notice", level: "warn", text: "aviso" },
    ]);
    expect(state.entries.map((entry) => entry.kind)).toEqual(["user", "notice"]);
    expect(reduceTranscript(state, { type: "opened", sessionId: "s2" })).toMatchObject({
      sessionId: "s2",
      entries: [],
    });
  });

  test("the agent's echo of the text just sent is not added twice", () => {
    const state = run([
      { type: "user", text: "oi" },
      update(chunk("user_message_chunk", "oi\n")),
      update(chunk("agent_message_chunk", "olá")),
    ]);
    expect(state.entries.map((entry) => [entry.kind, "text" in entry ? entry.text : ""])).toEqual([
      ["user", "oi"],
      ["agent", "olá"],
    ]);
  });

  test("the echo of a rewritten prompt is matched against the text sent", () => {
    const state = run([
      { type: "user", text: "veja @a.ts", sent: "veja @/w/a.ts" },
      update(chunk("user_message_chunk", "veja @/w/a.ts\n")),
    ]);
    expect(state.entries).toEqual([{ kind: "user", id: "user-0", text: "veja @a.ts" }]);
  });

  test("an echo split in chunks is consumed; a different user chunk is kept", () => {
    const split = run([
      { type: "user", text: "olá mundo" },
      update(chunk("user_message_chunk", "olá ")),
      update(chunk("user_message_chunk", "mundo")),
    ]);
    expect(split.entries).toEqual([{ kind: "user", id: "user-0", text: "olá mundo" }]);
    const other = run([
      { type: "user", text: "oi" },
      update(chunk("agent_message_chunk", "resposta")),
      update(chunk("user_message_chunk", "oi")),
    ]);
    expect(other.entries.map((entry) => entry.kind)).toEqual(["user", "agent", "user"]);
  });

  test("replayed user chunks build a user entry", () => {
    const state = run([
      update(chunk("user_message_chunk", "ol")),
      update(chunk("user_message_chunk", "á")),
    ]);
    expect(state.entries).toEqual([{ kind: "user", id: "user-0", text: "olá" }]);
  });

  test("details fill modes and config options without resetting the entries", () => {
    const state = run([
      { type: "user", text: "oi" },
      { type: "details", modes: [{ id: "a", name: "A" }], currentModeId: "a" },
    ]);
    expect(state.entries).toHaveLength(1);
    expect(state.modes).toEqual([{ id: "a", name: "A" }]);
    expect(state.currentModeId).toBe("a");
  });

  test("tool call locations are kept and updated", () => {
    const state = run([
      { type: "opened", sessionId: "s" },
      {
        type: "update",
        sessionId: "s",
        update: {
          sessionUpdate: "tool_call",
          toolCallId: "t",
          title: "x",
          locations: [{ path: "/a.ts" }, { line: 1 }],
        },
      },
      {
        type: "update",
        sessionId: "s",
        update: { sessionUpdate: "tool_call_update", toolCallId: "t", status: "completed" },
      },
    ]);
    expect(state.entries[0]).toMatchObject({ locations: ["/a.ts"], status: "completed" });
  });
});
