import { RequestError, type AgentSideConnection } from "@agentclientprotocol/sdk";
import type { TuiViewProps } from "@modular-cli/sdk";
import { createTestContext, type ProcessHandler } from "@modular-cli/sdk/testing";
import { KeymapProvider, TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { fakeAgent, INITIALIZED } from "../../test/fake-agent.js";
import { DEVIN_NOT_FOUND_HINT } from "../domain/devin-hints.js";
import type { LocalEntry } from "../domain/mentions.js";
import { createView } from "./DevinView.js";

const ENTRIES: LocalEntry[] = [
  { path: "README.md", kind: "file" },
  { path: "src", kind: "dir" },
  { path: "src/main.ts", kind: "file" },
];
const View = createView(() => Promise.resolve(ENTRIES));

const ENTER = "\r";
const DOWN = "\u001B[B";
const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

const devin = (extra: (connection: AgentSideConnection) => Record<string, unknown> = () => ({})) =>
  fakeAgent(
    (connection) =>
      ({
        initialize: () => Promise.resolve(INITIALIZED),
        newSession: () => Promise.resolve({ sessionId: "s1" }),
        prompt: () => Promise.resolve({ stopReason: "end_turn" }),
        cancel: () => Promise.resolve(),
        ...extra(connection),
      }) as never,
  );

const mount = (
  options: {
    args?: TuiViewProps["input"]["args"];
    options?: TuiViewProps["input"]["options"];
    binaryPath?: string;
    process?: ProcessHandler;
  } = {},
) => {
  const context = createTestContext({
    addonId: "devin",
    ...(options.binaryPath === undefined
      ? {}
      : { addonSettings: { binaryPath: options.binaryPath } }),
    ...(options.process === undefined ? {} : { process: options.process }),
  });
  const exits: number[] = [];
  const view = render(
    <ThemeProvider colorEnabled={false}>
      <TerminalProvider columns={80}>
        <KeymapProvider addonId="devin">
          <View
            input={{ args: options.args ?? {}, options: options.options ?? {} }}
            context={context}
            onExit={(code) => exits.push(code)}
          />
        </KeymapProvider>
      </TerminalProvider>
    </ThemeProvider>,
  );
  const screen = () => `${view.frames.join("\n")}\n${view.lastFrame() ?? ""}`;
  return { context, view, exits, screen };
};

describe("REQ-DEVIN-02 the chat command", () => {
  test("starts `devin acp --model x` and sends the prompt words as the first turn", async () => {
    const prompts: unknown[] = [];
    const agent = devin(() => ({
      prompt: (request: unknown) => {
        prompts.push(request);
        return Promise.resolve({ stopReason: "end_turn" });
      },
    }));
    const chat = mount({
      args: { prompt: ["explique", "este", "repositório"] },
      options: { model: "swe-1.5" },
      process: agent.handler,
    });
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]).toMatchObject({ prompt: [{ text: "explique este repositório" }] });
    expect(chat.context.captures.processes[0]).toMatchObject({
      executable: "devin",
      args: ["acp", "--model", "swe-1.5"],
    });
    chat.view.unmount();
  });

  test("--continue with --resume fails with INVALID_ARGUMENT, exit 2, and starts nothing", async () => {
    const agent = devin();
    const chat = mount({ options: { continue: true, resume: "s1" }, process: agent.handler });
    await vi.waitFor(() => expect(chat.exits).toEqual([2]));
    expect(chat.view.lastFrame()).toContain("INVALID_ARGUMENT");
    expect(agent.controls.spawns()).toBe(0);
    chat.view.unmount();
  });
});

describe("REQ-DEVIN-03 locating the agent", () => {
  test("binaryPath is the file started", async () => {
    const paths: unknown[] = [];
    const agent = devin();
    const chat = mount({
      binaryPath: "/opt/devin/bin/devin",
      process: (executable, args, options) => {
        paths.push(options.path);
        return agent.handler(executable, args, options);
      },
    });
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Mensagem ou /comando"));
    expect(paths).toEqual(["/opt/devin/bin/devin"]);
    expect(chat.context.captures.processes[0]?.args).toEqual(["acp"]);
    chat.view.unmount();
  });

  test("binaryPath with another file name is denied and nothing starts", async () => {
    const agent = devin();
    const chat = mount({ binaryPath: "/opt/x/bash", process: agent.handler });
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("AUTH/CAPABILITY_DENIED"));
    expect(agent.controls.spawns()).toBe(0);
    chat.view.unmount();
  });

  test("Devin missing shows the install hint and leaving exits with code 4", async () => {
    const chat = mount({ process: () => ({ failure: "executableNotFound" }) });
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("EXECUTABLE_NOT_FOUND"));
    expect(chat.screen().replace(/\s+/gu, " ")).toContain(DEVIN_NOT_FOUND_HINT.slice(0, 40));
    await settle();
    chat.view.stdin.write(DOWN);
    await settle();
    chat.view.stdin.write(ENTER);
    await vi.waitFor(() => expect(chat.exits).toEqual([4]));
    chat.view.unmount();
  });
});

describe("REQ-DEVIN-05 vendor extensions degrade", () => {
  test("an unsupported notification is ignored, a request gets method-not-found, the chat goes on", async () => {
    let answer: unknown;
    const turns: unknown[] = [];
    const agent = devin((connection) => ({
      prompt: async () => {
        await connection.extNotification("_cognition.ai/mcp/serversChanged", { servers: [] });
        answer = await connection
          .extMethod("_cognition.ai/reads/promptHistory", {})
          .catch((error: unknown) => error);
        turns.push("ok");
        return { stopReason: "end_turn" };
      },
    }));
    const chat = mount({ args: { prompt: ["oi"] }, process: agent.handler });
    await vi.waitFor(() => expect(turns).toHaveLength(1));
    expect(answer).toBeInstanceOf(RequestError);
    expect((answer as RequestError).code).toBe(-32601);
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Mensagem ou /comando"));
    expect(chat.exits).toEqual([]);
    chat.view.unmount();
  });
});

describe("REQ-DEVIN-04 @ mentions", () => {
  const recording = (prompts: { prompt: unknown[] }[]) =>
    devin(() => ({
      prompt: (request: { prompt: unknown[] }) => {
        prompts.push(request);
        return Promise.resolve({ stopReason: "end_turn" });
      },
    }));
  const type = async (chat: ReturnType<typeof mount>, text: string) => {
    chat.view.stdin.write(text);
    await new Promise((resolve) => setTimeout(resolve, 40));
  };

  test("@READ offers README.md as a file; @src offers the directory; the prompt carries the absolute path", async () => {
    const prompts: { prompt: unknown[] }[] = [];
    const chat = mount({ process: recording(prompts).handler });
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Mensagem ou /comando"));
    await settle();
    await type(chat, "@READ");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toMatch(/@README\.md\s+arquivo/u));
    await type(chat, ENTER);
    await type(chat, "e @src");
    await vi.waitFor(() => expect(chat.view.lastFrame()).toMatch(/@src\s+diretório/u));
    await type(chat, ENTER);
    await type(chat, ENTER);
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    const cwd = chat.context.config.getCwd();
    expect(prompts[0]?.prompt).toEqual([
      { type: "text", text: `@${cwd}/README.md e @${cwd}/src ` },
    ]);
    chat.view.unmount();
  });

  test("no match shows no suggestions and the prompt still sends", async () => {
    const prompts: { prompt: unknown[] }[] = [];
    const chat = mount({ process: recording(prompts).handler });
    await vi.waitFor(() => expect(chat.view.lastFrame()).toContain("Mensagem ou /comando"));
    await settle();
    await type(chat, "@nada");
    await settle();
    expect(chat.view.lastFrame()).not.toContain("arquivo");
    await type(chat, ENTER);
    await vi.waitFor(() => expect(prompts).toHaveLength(1));
    expect(prompts[0]?.prompt).toEqual([{ type: "text", text: "@nada" }]);
    chat.view.unmount();
  });
});
