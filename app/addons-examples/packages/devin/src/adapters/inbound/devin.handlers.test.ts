import { okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import { listSessionsHandler } from "./devin.handlers.js";

const run = async (response: unknown) => {
  const fetch = vi.fn(() => okAsync(response));
  const base = createTestContext({ addonId: "devin" });
  const context = {
    ...base,
    auth: { fetch },
    config: { getAddonSettings: () => ({ baseUrl: "http://x/" }) },
  };
  const result = await listSessionsHandler.execute({ args: {}, options: {} }, context as never);
  return { result, fetch, ui: base.captures.ui.map((event) => event.type) };
};

describe("devin session list handler", () => {
  test("fetches with the session and returns a table block", async () => {
    const json = async () => [{ id: "a", status: "running" }];
    const { result, fetch } = await run({ ok: true, json });
    expect(fetch).toHaveBeenCalledWith("http://x/v1/sessions");
    expect(result._unsafeUnwrap().blocks).toEqual([
      {
        kind: "table",
        columns: [
          { key: "id", header: "Sessão" },
          { key: "status", header: "Status" },
          { key: "title", header: "Título" },
        ],
        rows: [{ id: "a", status: "running", title: "a" }],
      },
    ]);
  });

  test("REQ-PRES-06 shows a spinner while it waits for the API and ends it", async () => {
    const json = async () => [];
    expect((await run({ ok: true, json })).ui).toEqual(["spinner.start", "spinner.stop"]);
    expect((await run({ ok: false, status: 500 })).ui).toEqual(["spinner.start", "spinner.fail"]);
  });

  test.each([
    [{ ok: false, status: 500 }],
    [{ ok: true, json: async () => Promise.reject(new Error("x")) }],
  ])("reports DEVIN_API_ERROR for a bad response", async (response) => {
    const { result } = await run(response);
    expect(result._unsafeUnwrapErr().code).toBe("DEVIN_API_ERROR");
  });
});
