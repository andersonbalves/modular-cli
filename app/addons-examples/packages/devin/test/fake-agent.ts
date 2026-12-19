// Copy of agent-client's test helper: a scripted process that speaks ACP over the testing kit.
import {
  AgentSideConnection,
  ndJsonStream,
  type Agent,
  type InitializeResponse,
  type NewSessionResponse,
} from "@agentclientprotocol/sdk";
import type { ProcessHandler } from "@modular-cli/sdk/testing";

export interface FakeAgentControls {
  /** The agent's side of the connection; use it to push `session/update` or ask for permission. */
  readonly connection: () => AgentSideConnection;
  /** Ends the process as if it crashed. */
  crash(code: number): void;
  /** How many processes were started. */
  readonly spawns: () => number;
}

export const INITIALIZED: InitializeResponse = {
  protocolVersion: 1,
  agentCapabilities: { loadSession: true, sessionCapabilities: { list: {}, close: {} } },
  authMethods: [],
};

export const NEW_SESSION: NewSessionResponse = { sessionId: "s1" };

/**
 * A scripted process that speaks ACP: its stdin feeds an `AgentSideConnection` built from `make`, and
 * the connection's output is the process's stdout (design: test strategy).
 */
export const fakeAgent = (
  make: (connection: AgentSideConnection, spawn: number) => Partial<Agent>,
): { handler: ProcessHandler; controls: FakeAgentControls } => {
  let spawns = 0;
  let current: AgentSideConnection | undefined;
  let crash: (code: number) => void = () => undefined;
  const handler: ProcessHandler = () => {
    spawns += 1;
    const spawn = spawns;
    const input = new TransformStream<Uint8Array, Uint8Array>();
    const writer = input.writable.getWriter();
    let started = false;
    return {
      onStdin: (bytes, io) => {
        if (!started) {
          started = true;
          crash = (code) => io.exit(code);
          const output = new WritableStream<Uint8Array>({ write: (chunk) => io.stdout(chunk) });
          current = new AgentSideConnection(
            (connection) => make(connection, spawn) as Agent,
            ndJsonStream(output, input.readable),
          );
        }
        void writer.write(bytes);
      },
    };
  };
  return {
    handler,
    controls: {
      connection: () => {
        if (current === undefined) throw new Error("no agent connection yet");
        return current;
      },
      crash: (code) => crash(code),
      spawns: () => spawns,
    },
  };
};
