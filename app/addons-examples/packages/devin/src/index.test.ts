import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const listCmd = manifest.commands[0]!;

describe("@modular-cli/addon-devin", () => {
  test("fails with NO_SESSION when no auth session is configured", async () => {
    const context = createTestContext({
      addonId: "devin",
      session: null,
    });
    const res = await runCommand(listCmd, context, { args: {}, options: {} });
    expect(res._unsafeUnwrapErr().code).toBe("NO_SESSION");
  });

  test("lists sessions when auth.fetch returns a stubbed response", async () => {
    const context = createTestContext({
      addonId: "devin",
      addonSettings: { baseUrl: "https://devin.example" },
      http: async () =>
        new Response(JSON.stringify([{ id: "sess-1", status: "running", title: "Fix tests" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    });

    const out = (await runCommand(listCmd, context, { args: {}, options: {} }))._unsafeUnwrap();
    expect(context.captures.requests[0]?.url).toBe("https://devin.example/v1/sessions");
    expect(out.blocks).toMatchObject([
      { kind: "table", rows: [{ id: "sess-1", status: "running", title: "Fix tests" }] },
    ]);
  });

  test("maps non-ok HTTP status and invalid JSON to DEVIN_API_ERROR", async () => {
    const ctx500 = createTestContext({
      addonId: "devin",
      http: async () => new Response("err", { status: 500 }),
    });
    const res500 = await runCommand(listCmd, ctx500, { args: {}, options: {} });
    expect(res500._unsafeUnwrapErr().code).toBe("DEVIN_API_ERROR");

    const ctxBadJson = createTestContext({
      addonId: "devin",
      http: async () => new Response("not-json", { status: 200 }),
    });
    const resBadJson = await runCommand(listCmd, ctxBadJson, { args: {}, options: {} });
    expect(resBadJson._unsafeUnwrapErr().code).toBe("DEVIN_API_ERROR");
  });

  test("uses the development stub when baseUrl is configured", async () => {
    const context = createTestContext({
      addonId: "devin",
      addonSettings: { baseUrl: "http://localhost:48086" },
      http: async () => Response.json([]),
    });
    expect((await runCommand(listCmd, context, { args: {}, options: {} })).isOk()).toBe(true);
    expect(context.captures.requests[0]?.url).toBe("http://localhost:48086/v1/sessions");
  });
});
