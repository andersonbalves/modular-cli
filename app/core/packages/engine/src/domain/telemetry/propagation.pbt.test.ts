import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { traceHeadersFor } from "./propagation.js";

const traceId = "0123456789abcdef0123456789abcdef";
const spanId = "0123456789abcdef";
const context = { traceId, spanId, sampled: true };

describe("REQ-PROP-02 traceHeadersFor", () => {
  test("never injects outside the targets (property)", () => {
    const label = fc.stringMatching(/^[a-z][a-z0-9]{0,8}$/);
    const host = fc.tuple(label, label).map(([a, b]) => `${a}.${b}`);
    fc.assert(
      fc.property(
        host,
        fc.array(host, { maxLength: 4 }),
        fc.constantFrom("http", "https"),
        fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }),
        (requestHost, targets, scheme, port) => {
          const url = `${scheme}://${requestHost}${port === undefined ? "" : `:${port}`}/p?x=1`;
          const injected = traceHeadersFor(url, targets, context) !== undefined;
          const defaultPort =
            (scheme === "http" && port === 80) || (scheme === "https" && port === 443);
          const effective =
            port === undefined || defaultPort ? requestHost : `${requestHost}:${port}`;
          expect(injected).toBe(targets.includes(effective));
        },
      ),
    );
  });
});
