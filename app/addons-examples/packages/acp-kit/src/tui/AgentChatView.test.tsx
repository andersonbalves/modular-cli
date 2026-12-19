import { RequestError, type AgentSideConnection } from "@agentclientprotocol/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { KeymapProvider, TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { Result } from "neverthrow";
import { describe, expect, test, vi } from "vitest";
import { fakeAgent, INITIALIZED } from "../../test/fake-agent.js";
import { AgentChatView, type AgentChatViewProps } from "./AgentChatView.js";

const ENTER = "\r";
const ESC = "\u001B";
const CTRL_C = "\u0003";
const SHIFT_TAB = "\u001B[Z";
const DOWN = "\u001B[B";

/** Ink attaches its key listener after the frame is written; a person is slower than that, a test is not. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

const MODES = {
  availableModes: [
    { id: "normal", name: "Normal" },
    { id: "accept-edits", name: "Accept edits" },
  ],
  currentModeId: "normal",
};
const MODEL = {
  id: "model",
  name: "Modelo",
  category: "model",
  type: "select",
  currentValue: "m1",
  options: [
    { value: "m1", name: "Modelo 1" },
    { value: "m2", name: "Modelo 2" },
  ],
};

type Handlers = Parameters<typeof fakeAgent>[0];

const standard =
  (
    extra: (connection: AgentSideConnection, spawn: number) => Record<string, unknown> = () => ({}),
  ): Handlers =>
  (connection, spawn) =>
    ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: () => Promise.resolve({ sessionId: "s1", modes: MODES, configOptions: [MODEL] }),
      loadSession: () => Promise.resolve({}),
      prompt: () => Promise.resolve({ stopReason: "end_turn" }),
      cancel: () => Promise.resolve(),
      ...extra(connection, spawn),
    }) as never;

const mount = (
  handlers: Handlers,
  props: Partial<Pick<AgentChatViewProps, "extension" | "flushMs" | "initialPrompt" | "open">> = {},
  terminal: { fullScreen?: boolean; rows?: number; reservedRows?: number } = {},
) => {
  const agent = fakeAgent(handlers);
  const context = createTestContext({ process: agent.handler });
  const done: Result<void, unknown>[] = [];
  const turns: unknown[] = [];
  const view = render(
    <ThemeProvider colorEnabled={false}>
      <TerminalProvider columns={80} {...terminal}>
        <KeymapProvider addonId="agent">
          <AgentChatView
            process={context.process}
            agentName="Agente"
            start={{ executable: "devin", args: ["acp"] }}
            cwd="/work"
            client={{ name: "modular-cli", version: "0" }}
            onDone={(result) => done.push(result)}
            onTurn={(telemetry) => turns.push(telemetry)}
            {...props}
          />
        </KeymapProvider>
      </TerminalProvider>
    </ThemeProvider>,
  );
  const everything = () => view.frames.join("\n");
  const screen = () => `${everything()}\n${view.lastFrame() ?? ""}`;
  const ready = async () => {
    await vi.waitFor(() => expect(view.lastFrame()).toContain("Mensagem ou /comando"));
    await new Promise((resolve) => setTimeout(resolve, 60));
  };
  const type = async (text: string) => {
    view.stdin.write(text);
    await new Promise((resolve) => setTimeout(resolve, 30));
  };
  const send = async (text: string) => {
    await type(text);
    await type(ENTER);
  };
  return { agent, context, view, done, turns, everything, screen, ready, type, send };
};

const message = (text: string) => ({
  sessionUpdate: "agent_message_chunk" as const,
  content: { type: "text" as const, text },
});

describe("REQ-AGENT-05/06 transcript and turn", () => {
  test("a prompt shows the user message, the agent's markdown and ends the turn", async () => {
    const chat = mount(
      standard((connection) => ({
        prompt: async () => {
          await connection.sessionUpdate({
            sessionId: "s1",
            update: message("## Título\n\ncorpo"),
          });
          return { stopReason: "end_turn" };
        },
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.screen()).toContain("corpo"));
    expect(chat.screen()).toContain("❭ oi");
    await vi.waitFor(() => expect(chat.turns).toHaveLength(1));
    expect(chat.turns[0]).toMatchObject({ stopReason: "end_turn", messages: 1 });
    chat.view.unmount();
  });

  test("thoughts are collapsed, tool calls show kind, title, path, status and diff, plans become tasks", async () => {
    const chat = mount(
      standard((connection) => ({
        prompt: async () => {
          const update = (value: Record<string, unknown>) =>
            connection.sessionUpdate({ sessionId: "s1", update: value as never });
          await update({
            sessionUpdate: "agent_thought_chunk",
            content: { type: "text", text: "segredo\nlinha 2" },
          });
          await update({
            sessionUpdate: "tool_call",
            toolCallId: "t1",
            title: "Editar a.ts",
            kind: "edit",
            status: "completed",
            locations: [{ path: "src/a.ts" }],
            content: [{ type: "diff", path: "src/a.ts", oldText: "um\n", newText: "dois\n" }],
          });
          await update({
            sessionUpdate: "plan",
            entries: [
              { content: "passo A", status: "pending", priority: "medium" },
              { content: "passo B", status: "in_progress", priority: "medium" },
              { content: "passo C", status: "completed", priority: "medium" },
            ],
          });
          await update(message("fim"));
          return { stopReason: "end_turn" };
        },
      })),
    );
    await chat.ready();
    await chat.send("faça");
    await vi.waitFor(() => expect(chat.screen()).toContain("fim"));
    const screen = chat.screen();
    expect(screen).toContain("▸ pensamento");
    expect(screen).not.toContain("segredo");
    expect(screen).toMatch(/✓ edit Editar a\.ts/);
    expect(screen).toContain("src/a.ts");
    expect(screen).toMatch(/\+ dois/);
    expect(screen).toContain("passo A");
    expect(screen).toContain("passo C");
    chat.view.unmount();
  });

  test("a working line with the elapsed time shows during the turn and goes away", async () => {
    let finish: () => void = () => undefined;
    const chat = mount(
      standard(() => ({
        prompt: () =>
          new Promise((resolve) => (finish = () => resolve({ stopReason: "end_turn" }))),
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toMatch(/trabalhando… \d+s/));
    finish();
    await vi.waitFor(() => expect(chat.view.lastFrame()).not.toContain("trabalhando"));
    chat.view.unmount();
  });

  test.each([
    ["refusal", "recusou"],
    ["max_tokens", "limite de tokens"],
    ["max_turn_requests", "limite de requisições"],
  ])("stop reason %s shows a warning and the prompt stays usable", async (stopReason, text) => {
    const chat = mount(standard(() => ({ prompt: () => Promise.resolve({ stopReason }) })));
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.screen()).toContain(text));
    expect(chat.view.lastFrame()).toContain("Mensagem ou /comando");
    chat.view.unmount();
  });

  test("enter during a turn sends nothing and the text stays in the field", async () => {
    const prompts: unknown[] = [];
    const chat = mount(
      standard(() => ({
        prompt: (request: unknown) => {
          prompts.push(request);
          return new Promise(() => undefined);
        },
      })),
    );
    await chat.ready();
    await chat.send("primeiro");
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    await chat.send("segundo");
    expect(prompts).toHaveLength(1);
    expect(chat.view.lastFrame()).toContain("segundo");
    chat.view.unmount();
  });
});

describe("REQ-AGENT-07 interrupt and exit", () => {
  test("esc sends session/cancel once, the turn ends cancelled and is marked interrupted", async () => {
    const cancels: unknown[] = [];
    let release: (value: unknown) => void = () => undefined;
    const chat = mount(
      standard(() => ({
        prompt: () => new Promise((resolve) => (release = resolve)),
        cancel: () => {
          cancels.push(1);
          release({ stopReason: "cancelled" });
          return Promise.resolve();
        },
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("trabalhando"));
    await chat.type(ESC);
    await chat.type(ESC);
    await vi.waitFor(() => expect(chat.screen()).toContain("Turno interrompido"));
    expect(cancels).toHaveLength(1);
    chat.view.unmount();
  });

  test("esc when idle does nothing", async () => {
    const cancels: unknown[] = [];
    const chat = mount(standard(() => ({ cancel: () => void cancels.push(1) })));
    await chat.ready();
    await chat.type(ESC);
    expect(cancels).toEqual([]);
    chat.view.unmount();
  });

  test("ctrl+c kills the agent process and ends with CANCELLED", async () => {
    const chat = mount(standard(() => ({ prompt: () => new Promise(() => undefined) })));
    await chat.ready();
    await chat.send("oi");
    await chat.type(CTRL_C);
    await vi.waitFor(() => expect(chat.done).toHaveLength(1));
    expect(chat.context.captures.processes[0]?.killed).toBe(true);
    const result = chat.done[0];
    expect(result?.isErr() && (result.error as { category: string }).category).toBe("CANCELLED");
    chat.view.unmount();
  });

  test("/exit closes the session, kills the process and ends ok", async () => {
    const chat = mount(standard());
    await chat.ready();
    await chat.send("/exit");
    await chat.type(ENTER);
    await vi.waitFor(() => expect(chat.done).toHaveLength(1));
    expect(chat.done[0]?.isOk()).toBe(true);
    expect(chat.context.captures.processes[0]?.killed).toBe(true);
    chat.view.unmount();
  });
});

describe("REQ-AGENT-08 permission requests", () => {
  const OPTIONS = [
    { optionId: "once", name: "Permitir uma vez", kind: "allow_once" },
    { optionId: "always", name: "Permitir sempre", kind: "allow_always" },
    { optionId: "no", name: "Rejeitar", kind: "reject_once" },
  ];
  const ask = (connection: AgentSideConnection, title: string, command?: string) =>
    connection.requestPermission({
      sessionId: "s1",
      toolCall: {
        toolCallId: title,
        title,
        kind: "execute",
        ...(command === undefined ? {} : { rawInput: { command } }),
      },
      options: OPTIONS as never,
    });

  test("the request shows the command and options in order; the chosen option id goes back; the next one follows", async () => {
    const answers: string[] = [];
    const chat = mount(
      standard((connection) => ({
        prompt: async () => {
          const first = ask(connection, "Rodar testes", "pnpm test");
          const second = ask(connection, "Segundo pedido");
          for (const response of await Promise.all([first, second])) {
            const outcome = response.outcome;
            answers.push(outcome.outcome === "selected" ? outcome.optionId : outcome.outcome);
          }
          return { stopReason: "end_turn" };
        },
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("pnpm test"));
    const frame = chat.view.lastFrame() ?? "";
    expect(frame.indexOf("Permitir uma vez")).toBeLessThan(frame.indexOf("Permitir sempre"));
    expect(frame.indexOf("Permitir sempre")).toBeLessThan(frame.indexOf("Rejeitar"));
    expect(frame).not.toContain("Segundo pedido");
    await settle();
    await chat.type(ENTER);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Segundo pedido"));
    await settle();
    await chat.type(DOWN);
    await chat.type(ENTER);
    await vi.waitFor(() => expect(answers).toEqual(["once", "always"]));
    chat.view.unmount();
  });

  test("esc on a request interrupts the turn and answers pending requests as cancelled", async () => {
    const answers: string[] = [];
    let release: (value: unknown) => void = () => undefined;
    const chat = mount(
      standard((connection) => ({
        prompt: () =>
          new Promise((resolve) => {
            release = resolve;
            void ask(connection, "Rodar").then((response) =>
              answers.push(response.outcome.outcome),
            );
          }),
        cancel: () => {
          release({ stopReason: "cancelled" });
          return Promise.resolve();
        },
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Permissão solicitada"));
    await chat.type(ESC);
    await vi.waitFor(() => expect(answers).toEqual(["cancelled"]));
    chat.view.unmount();
  });

  test("a request after the cancel is answered as cancelled without being shown", async () => {
    const answers: string[] = [];
    let connectionRef: AgentSideConnection | undefined;
    let release: (value: unknown) => void = () => undefined;
    const chat = mount(
      standard((connection) => ({
        prompt: () =>
          new Promise((resolve) => {
            connectionRef = connection;
            release = resolve;
          }),
        cancel: () => Promise.resolve(),
      })),
    );
    await chat.ready();
    await chat.send("oi");
    await vi.waitFor(() => expect(connectionRef).toBeDefined());
    await chat.type(ESC);
    const response = await ask(connectionRef as AgentSideConnection, "Tarde");
    answers.push(response.outcome.outcome);
    expect(answers).toEqual(["cancelled"]);
    expect(chat.view.lastFrame()).not.toContain("Tarde");
    release({ stopReason: "cancelled" });
    chat.view.unmount();
  });
});

describe("REQ-AGENT-09 commands, modes and config options", () => {
  test("/ completes the agent's commands and the client commands", async () => {
    const chat = mount(
      standard((connection) => ({
        newSession: async () => {
          setTimeout(
            () =>
              void connection.sessionUpdate({
                sessionId: "s1",
                update: {
                  sessionUpdate: "available_commands_update",
                  availableCommands: [{ name: "review", description: "Revisar" }],
                },
              }),
            10,
          );
          return { sessionId: "s1", modes: MODES, configOptions: [MODEL] };
        },
      })),
    );
    await chat.ready();
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modo: Normal"));
    await chat.type("/");
    await vi.waitFor(() => {
      const frame = chat.view.lastFrame() ?? "";
      expect(frame).toContain("/review");
      expect(frame).toContain("/exit");
      expect(frame).toContain("/sessions");
      expect(frame).toContain("/mode");
      expect(frame).toContain("/model");
    });
    chat.view.unmount();
  });

  test("an agent command is sent as prompt text", async () => {
    const prompts: { prompt: { text: string }[] }[] = [];
    const chat = mount(
      standard(() => ({
        prompt: (request: { prompt: { text: string }[] }) => {
          prompts.push(request);
          return Promise.resolve({ stopReason: "end_turn" });
        },
      })),
    );
    await chat.ready();
    await chat.send("/review src");
    await vi.waitFor(() => expect(prompts[0]?.prompt[0]?.text).toBe("/review src"));
    chat.view.unmount();
  });

  test("/model picks a model, sets the option and the status bar shows it", async () => {
    const sets: unknown[] = [];
    const chat = mount(
      standard(() => ({
        setSessionConfigOption: (request: unknown) => {
          sets.push(request);
          return Promise.resolve({ configOptions: [] });
        },
      })),
    );
    await chat.ready();
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modelo: Modelo 1"));
    await chat.send("/model");
    await chat.type(ENTER);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Modelo 2"));
    await chat.type(DOWN);
    await chat.type(ENTER);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modelo: Modelo 2"));
    expect(sets).toEqual([{ sessionId: "s1", configId: "model", value: "m2" }]);
    chat.view.unmount();
  });

  test("shift+tab cycles the mode", async () => {
    const modes: unknown[] = [];
    const chat = mount(
      standard(() => ({
        setSessionMode: (request: unknown) => {
          modes.push(request);
          return Promise.resolve({});
        },
      })),
    );
    await chat.ready();
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modo: Normal"));
    await chat.type(SHIFT_TAB);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modo: Accept edits"));
    expect(modes).toEqual([{ sessionId: "s1", modeId: "accept-edits" }]);
    chat.view.unmount();
  });

  test("a setter failure keeps the previous mode and shows the agent's message", async () => {
    const chat = mount(
      standard(() => ({
        setSessionMode: () => Promise.reject(new RequestError(-32000, "modo recusado")),
      })),
    );
    await chat.ready();
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("modo: Normal"));
    await chat.type(SHIFT_TAB);
    await vi.waitFor(() => expect(chat.screen()).toContain("modo recusado"));
    expect(chat.view.lastFrame()).toContain("modo: Normal");
    chat.view.unmount();
  });
});

describe("REQ-AGENT-05 fast stream", () => {
  test("1000 chunks redraw at most 30 times in a second and the text is complete", async () => {
    const chat = mount(
      standard((connection) => ({
        prompt: async () => {
          for (let index = 0; index < 1000; index += 1) {
            await connection.sessionUpdate({ sessionId: "s1", update: message(`p${index} `) });
          }
          return { stopReason: "end_turn" };
        },
      })),
    );
    await chat.ready();
    const before = chat.view.frames.length;
    const started = Date.now();
    await chat.send("flood");
    await vi.waitFor(() => expect(chat.screen()).toContain("p999"), { timeout: 5000 });
    const seconds = Math.max(1, (Date.now() - started) / 1000);
    expect(chat.view.frames.length - before).toBeLessThanOrEqual(30 * Math.ceil(seconds) + 6);
    chat.view.unmount();
  });
});

describe("REQ-AGENT-11 crash and restart", () => {
  test("a start failure shows the hint and leaving ends with that error", async () => {
    const context = createTestContext({ process: () => ({ failure: "executableNotFound" }) });
    const done: Result<void, { code: string }>[] = [];
    const view = render(
      <ThemeProvider colorEnabled={false}>
        <TerminalProvider columns={80}>
          <KeymapProvider addonId="agent">
            <AgentChatView
              process={context.process}
              agentName="Agente"
              start={{ executable: "devin", args: ["acp"] }}
              cwd="/work"
              client={{ name: "modular-cli", version: "0" }}
              onDone={(result) => done.push(result as never)}
            />
          </KeymapProvider>
        </TerminalProvider>
      </ThemeProvider>,
    );
    await vi.waitFor(() => expect(view.lastFrame()).toContain("EXECUTABLE_NOT_FOUND"));
    expect(view.lastFrame()).toContain("Instale o programa");
    await settle();
    view.stdin.write(DOWN);
    await settle();
    view.stdin.write(ENTER);
    await vi.waitFor(() => expect(done).toHaveLength(1));
    expect(done[0]?.isErr() && done[0].error.code).toBe("EXECUTABLE_NOT_FOUND");
    view.unmount();
  });

  test("a crash shows AGENT_EXITED with the status; restart starts again and loads the same session", async () => {
    const loads: unknown[] = [];
    const chat = mount(
      standard(() => ({
        loadSession: (request: unknown) => {
          loads.push(request);
          return Promise.resolve({});
        },
      })),
    );
    await chat.ready();
    chat.agent.controls.crash(1);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("AGENT_EXITED"));
    expect(chat.view.lastFrame()).toMatch(/código\s+1/);
    await chat.type(ENTER);
    await vi.waitFor(() => expect(loads).toHaveLength(1));
    expect(chat.agent.controls.spawns()).toBe(2);
    chat.view.unmount();
  });
});

describe("REQ-DEVIN-02 how the chat opens", () => {
  test("an initial prompt is sent as the first turn", async () => {
    const prompts: unknown[] = [];
    const chat = mount(
      standard(() => ({
        prompt: (request: unknown) => {
          prompts.push(request);
          return Promise.resolve({ stopReason: "end_turn" });
        },
      })),
      { initialPrompt: "explique este repositório" },
    );
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]).toMatchObject({
      sessionId: "s1",
      prompt: [{ type: "text", text: "explique este repositório" }],
    });
    await vi.waitFor(() => expect(chat.screen()).toContain("❭ explique este repositório"));
    chat.view.unmount();
  });

  test("pick lists the sessions before opening one and loads the chosen session", async () => {
    const loads: unknown[] = [];
    let created = 0;
    const chat = mount(
      standard(() => ({
        listSessions: () =>
          Promise.resolve({
            sessions: [
              { sessionId: "a1", cwd: "/work", title: "Primeira" },
              { sessionId: "b2", cwd: "/work", title: "Segunda" },
            ],
          }),
        newSession: () => {
          created += 1;
          return Promise.resolve({ sessionId: "s1" });
        },
        loadSession: (request: unknown) => {
          loads.push(request);
          return Promise.resolve({});
        },
      })),
      { open: { kind: "pick" } },
    );
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Segunda"));
    await settle();
    await chat.type(DOWN);
    await chat.type(ENTER);
    await vi.waitFor(() => expect(loads).toHaveLength(1));
    expect(loads[0]).toMatchObject({ sessionId: "b2" });
    expect(created).toBe(0);
    chat.view.unmount();
  });

  test("esc on the picker opens a new session instead", async () => {
    let created = 0;
    const chat = mount(
      standard(() => ({
        listSessions: () =>
          Promise.resolve({ sessions: [{ sessionId: "a1", cwd: "/work", title: "Primeira" }] }),
        newSession: () => {
          created += 1;
          return Promise.resolve({ sessionId: "s1" });
        },
      })),
      { open: { kind: "pick" } },
    );
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Primeira"));
    await settle();
    await chat.type(ESC);
    await chat.ready();
    expect(created).toBe(1);
    chat.view.unmount();
  });

  test("pick with no saved session opens a new one", async () => {
    let created = 0;
    const chat = mount(
      standard(() => ({
        listSessions: () => Promise.resolve({ sessions: [] }),
        newSession: () => {
          created += 1;
          return Promise.resolve({ sessionId: "s1" });
        },
      })),
      { open: { kind: "pick" } },
    );
    await chat.ready();
    expect(created).toBe(1);
    chat.view.unmount();
  });
});

describe("REQ-AGENT-10 mentions", () => {
  const files = [
    { label: "README.md", detail: "arquivo" },
    { label: "src", detail: "diretório" },
  ];
  const mentions = {
    search: (query: string) =>
      Promise.resolve(
        files.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
      ),
    encode: (item: { label: string }) => ({
      kind: "text" as const,
      replacement: `@/work/${item.label}`,
    }),
  };
  const recording = (prompts: unknown[]) =>
    standard(() => ({
      prompt: (request: unknown) => {
        prompts.push(request);
        return Promise.resolve({ stopReason: "end_turn" });
      },
    }));

  test("@ offers the wrapper's items; an accepted one is sent rewritten, the entry keeps the label", async () => {
    const prompts: { prompt: unknown[] }[] = [];
    const chat = mount(recording(prompts), { extension: { mentions } });
    await chat.ready();
    await chat.type("explique @READ");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("arquivo"));
    expect(chat.view.lastFrame()).not.toContain("diretório");
    await chat.type(ENTER);
    await chat.send("");
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]?.prompt).toEqual([{ type: "text", text: "explique @/work/README.md " }]);
    expect(chat.view.lastFrame()).toContain("explique @README.md");
    chat.view.unmount();
  });

  test("no match shows no list and enter still sends; an edited mention goes as typed", async () => {
    const prompts: { prompt: unknown[] }[] = [];
    const chat = mount(recording(prompts), { extension: { mentions } });
    await chat.ready();
    await chat.type("@src");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("diretório"));
    await chat.type(ENTER);
    await chat.type("\u007F\u007Fx");
    await chat.send(" @nada");
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]?.prompt).toEqual([{ type: "text", text: "@srx @nada" }]);
    chat.view.unmount();
  });

  test("without a provider @ text is sent as typed", async () => {
    const prompts: { prompt: unknown[] }[] = [];
    const chat = mount(recording(prompts));
    await chat.ready();
    await chat.send("@README.md");
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]?.prompt).toEqual([{ type: "text", text: "@README.md" }]);
    chat.view.unmount();
  });
});

describe("REQ-AGENT-14 full-screen layout", () => {
  const PAGE_UP = "\u001B[5~";
  const long = Array.from({ length: 40 }, (_, i) => `linha ${i}`).join("\n\n");
  const answering = standard((connection) => ({
    prompt: async () => {
      await connection.sessionUpdate({ sessionId: "s1", update: message(long) });
      return { stopReason: "end_turn" };
    },
  }));

  test("the prompt, status and keys stay at the bottom of the body under the Host header; pgup scrolls", async () => {
    const chat = mount(answering, {}, { fullScreen: true, rows: 20, reservedRows: 1 });
    await chat.ready();
    await chat.send("conte até 40");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("linha 39"));
    const lines = (chat.view.lastFrame() ?? "").split("\n");
    expect(lines).toHaveLength(19);
    expect(lines.slice(-4).join("\n")).toContain("Mensagem ou /comando");
    expect(lines.at(-1)).toContain("pgup/pgdown");
    expect(chat.view.lastFrame()).not.toContain("linha 30");
    await chat.type(PAGE_UP);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("linha 30"));
    expect(chat.view.lastFrame()).not.toContain("linha 39");
    chat.view.unmount();
  });

  test("inline, there is no scroll hint and the frame grows with the transcript", async () => {
    const chat = mount(answering);
    await chat.ready();
    await chat.send("conte até 40");
    await vi.waitFor(() => expect(chat.screen()).toContain("linha 39"));
    expect(chat.view.lastFrame()).not.toContain("pgup/pgdown");
    chat.view.unmount();
  });
});
