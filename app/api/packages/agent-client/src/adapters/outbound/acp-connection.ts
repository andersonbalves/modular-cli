import {
  ClientSideConnection,
  type AnyMessage,
  type Client,
  type Stream,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
} from "@agentclientprotocol/sdk";
import type { ProcessHandle } from "@modular-cli/sdk";

/** What the agent asks of the client; everything else is answered as unsupported by the SDK. */
export interface AcpClientHandlers {
  sessionUpdate(sessionId: string, update: unknown): void;
  requestPermission(request: RequestPermissionRequest): Promise<RequestPermissionResponse>;
  extNotification?(method: string, params: Record<string, unknown>): void;
  extMethod?(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** A message was dropped as malformed; the note never carries its content (REQ-AGENT-12). */
  debug?(note: string): void;
}

/** The process's stdout as a Web stream, so the ACP SDK can read it. */
const readable = (source: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> => {
  const iterator = source[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done === true) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await iterator.return?.();
    },
  });
};

/** The process's stdin as a Web stream. */
const writable = (handle: ProcessHandle): WritableStream<Uint8Array> =>
  new WritableStream<Uint8Array>({
    write: (chunk) => handle.write(chunk),
    close: () => handle.end(),
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A `session/update` must carry an object update; the SDK would only log and drop anything else. */
const wellFormed = (message: unknown): message is AnyMessage =>
  isRecord(message) &&
  (message["method"] !== "session/update" ||
    (isRecord(message["params"]) && isRecord(message["params"]["update"])));

/**
 * Newline-delimited JSON messages, decoded here so that a malformed line or update is dropped with a
 * debug note instead of reaching the SDK, which would print it to the terminal.
 */
const messageStream = (
  output: WritableStream<Uint8Array>,
  input: ReadableStream<Uint8Array>,
  debug: (note: string) => void,
): Stream => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (line: string, controller: TransformStreamDefaultController<AnyMessage>): void => {
    if (line.trim() === "") return;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      debug("linha JSON inválida");
      return;
    }
    if (wellFormed(message)) controller.enqueue(message);
    else debug("session/update malformado");
  };
  const readable = input.pipeThrough(
    new TransformStream<Uint8Array, AnyMessage>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) parse(line, controller);
      },
      flush(controller) {
        parse(buffer, controller);
      },
    }),
  );
  const writer = output.getWriter();
  const writable = new WritableStream<AnyMessage>({
    write: (message) => writer.write(encoder.encode(`${JSON.stringify(message)}\n`)),
    close: () => writer.close(),
  });
  return { readable, writable };
};

/** Connects the ACP SDK to a process handle obtained from the process port (REQ-AGENT-01). */
export const connectAcp = (
  handle: ProcessHandle,
  handlers: AcpClientHandlers,
): ClientSideConnection => {
  const stream = messageStream(writable(handle), readable(handle.stdout), (note) =>
    handlers.debug?.(note),
  );
  return new ClientSideConnection((): Client => {
    const client: Client = {
      requestPermission: (params) => handlers.requestPermission(params),
      sessionUpdate: (params) => {
        handlers.sessionUpdate(params.sessionId, params.update);
      },
    };
    const { extNotification, extMethod } = handlers;
    if (extNotification !== undefined) {
      client.extNotification = (method, params) => {
        extNotification(method, params);
      };
    }
    if (extMethod !== undefined) client.extMethod = (method, params) => extMethod(method, params);
    return client;
  }, stream);
};
