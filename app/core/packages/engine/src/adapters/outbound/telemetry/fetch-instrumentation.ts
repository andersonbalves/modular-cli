import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { decideSampling } from "../../../domain/telemetry/select-records.js";
import { traceHeadersFor } from "../../../domain/telemetry/propagation.js";
import type { Policy } from "../../../domain/policy/policy.js";
import type { ClientSpan, Recorder } from "./recorder.js";

/**
 * The request object `undici` (Node's `fetch`) publishes on its diagnostics channels. Pinned by
 * `fetch-channels.contract.test.ts` against the runtime we ship.
 */
interface UndiciRequest {
  readonly origin?: string;
  readonly method?: string;
  readonly path?: string;
  /** Flat `[name, value, name, value, ...]` in current undici; a header block string in old ones. */
  readonly headers?: unknown;
  addHeader(name: string, value: string): void;
}

const hasHeader = (headers: unknown, name: string): boolean => {
  if (Array.isArray(headers)) {
    return headers.some(
      (entry, index) =>
        index % 2 === 0 && typeof entry === "string" && entry.toLowerCase() === name,
    );
  }
  return typeof headers === "string" && new RegExp(`^${name}:`, "im").test(headers);
};

/** The URL of the request without query string or fragment (REQ-PROP-01). */
const urlWithoutQuery = (request: UndiciRequest): string =>
  `${request.origin ?? ""}${(request.path ?? "").replace(/[?#].*$/, "")}`;

const errorType = (error: unknown): string => {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  if (typeof code === "string") return code;
  return typeof name === "string" ? name : "Error";
};

export interface FetchInstrumentationOptions {
  readonly recorder: Recorder;
  readonly telemetry: Pick<Policy["telemetry"], "propagationTargets" | "sampleRate">;
}

/**
 * Records every global `fetch` as a client span child of the active span and sends the W3C trace
 * context to the policy's propagation targets only (REQ-PROP-01/02/03, ADR 0005, ADR 0006), through
 * the `undici:request:*` diagnostics channels: nothing is loaded and addons do nothing. Returns the
 * function that unsubscribes.
 */
export const installFetchInstrumentation = (options: FetchInstrumentationOptions): (() => void) => {
  const open = new WeakMap<object, ClientSpan>();
  const { recorder, telemetry } = options;

  const onCreate = (message: unknown): void => {
    const { request } = message as { request: UndiciRequest };
    const url = urlWithoutQuery(request);
    const parsed = URL.canParse(url) ? new URL(url) : undefined;
    const span = recorder.openClientSpan(request.method ?? "HTTP", {
      "http.request.method": request.method ?? "",
      "url.full": url,
      ...(parsed === undefined
        ? {}
        : { "server.address": parsed.hostname, "url.scheme": parsed.protocol.replace(":", "") }),
    });
    if (span === undefined) return;
    open.set(request, span);
    if (hasHeader(request.headers, "traceparent")) return;
    const headers = traceHeadersFor(url, telemetry.propagationTargets, {
      traceId: span.traceId,
      spanId: span.spanId,
      sampled: decideSampling(telemetry.sampleRate, recorder.sampleUnit()),
    });
    for (const [name, value] of Object.entries(headers ?? {})) request.addHeader(name, value);
  };

  const finish = (
    request: object,
    attributes: Record<string, string | number>,
    status: "ok" | "error",
  ): void => {
    const span = open.get(request);
    if (span === undefined) return;
    open.delete(request);
    span.end(attributes, status);
  };

  const onHeaders = (message: unknown): void => {
    const { request, response } = message as { request: object; response: { statusCode: number } };
    finish(
      request,
      { "http.response.status_code": response.statusCode },
      response.statusCode >= 400 ? "error" : "ok",
    );
  };

  const onError = (message: unknown): void => {
    const { request, error } = message as { request: object; error: unknown };
    finish(request, { "error.type": errorType(error) }, "error");
  };

  // A throwing subscriber would surface as an uncaught exception: telemetry must never do that.
  const safe =
    (handler: (message: unknown) => void) =>
    (message: unknown): void => {
      try {
        handler(message);
      } catch {
        // Instrumentation is best effort.
      }
    };
  const handlers = [
    ["undici:request:create", safe(onCreate)],
    ["undici:request:headers", safe(onHeaders)],
    ["undici:request:error", safe(onError)],
  ] as const;
  for (const [name, handler] of handlers) subscribe(name, handler);
  return () => {
    for (const [name, handler] of handlers) unsubscribe(name, handler);
  };
};
