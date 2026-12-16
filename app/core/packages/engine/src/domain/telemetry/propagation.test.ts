import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { formatTraceparent, hostMatchesTarget, traceHeadersFor } from "./propagation.js";

const traceId = "0123456789abcdef0123456789abcdef";
const spanId = "0123456789abcdef";
const context = { traceId, spanId, sampled: true };

describe("REQ-PROP-03 traceparent format", () => {
  test("version 00, ids and flags", () => {
    expect(formatTraceparent({ traceId, spanId, sampled: true })).toBe(
      `00-${traceId}-${spanId}-01`,
    );
    expect(formatTraceparent({ traceId, spanId, sampled: false })).toBe(
      `00-${traceId}-${spanId}-00`,
    );
  });
});

describe("REQ-PROP-02 host matching", () => {
  test.each([
    ["https://api.acme.test/v1?q=1", ["api.acme.test"], true],
    ["https://API.ACME.TEST/v1", ["api.acme.test"], true],
    ["https://api.acme.test:443/v1", ["api.acme.test"], true],
    ["http://localhost:48086/x", ["localhost:48086"], true],
    ["http://localhost:48086/x", ["localhost"], false],
    ["http://localhost/x", ["localhost:48086"], false],
    ["https://api.acme.test:8443/", ["api.acme.test"], false],
    ["https://evil.api.acme.test/", ["api.acme.test"], false],
    ["https://api.acme.test.evil.example/", ["api.acme.test"], false],
    ["https://acme.test/", ["api.acme.test"], false],
    ["https://x.test/", [], false],
    ["not a url", ["x.test"], false],
  ])("%s against %j -> %s", (url, targets, expected) => {
    expect(hostMatchesTarget(url, targets)).toBe(expected);
  });
});

describe("REQ-PROP-02 traceHeadersFor", () => {
  test("adds traceparent for a target", () => {
    expect(traceHeadersFor("https://api.acme.test/x", ["api.acme.test"], context)).toEqual({
      traceparent: `00-${traceId}-${spanId}-01`,
    });
  });

  test("adds tracestate when the execution has one", () => {
    expect(
      traceHeadersFor("https://api.acme.test/x", ["api.acme.test"], {
        ...context,
        tracestate: "vendor=1",
      }),
    ).toEqual({ traceparent: `00-${traceId}-${spanId}-01`, tracestate: "vendor=1" });
  });

  test("carries the sampling decision in the flags", () => {
    const headers = traceHeadersFor("https://api.acme.test/", ["api.acme.test"], {
      ...context,
      sampled: false,
    });
    expect(headers?.["traceparent"]).toMatch(/-00$/);
  });

  test("adds nothing for a host that is not a target", () => {
    expect(traceHeadersFor("https://other.test/", ["api.acme.test"], context)).toBeUndefined();
  });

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
