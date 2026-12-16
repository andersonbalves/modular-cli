import { expect, test, vi } from "vitest";
import { createHeadlessBrowser, createOpenBrowser } from "./auth-browser.js";

test("REQ-AUTH-02 headless follows redirects through the loopback callback", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/next" } }))
    .mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1:1234/callback?code=ok" },
      }),
    )
    .mockResolvedValueOnce(new Response("ok"));
  await createHeadlessBrowser(fetcher).open(
    "http://localhost:58085/authorize",
    new AbortController().signal,
  );
  expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
    "http://localhost:58085/authorize",
    "http://localhost:58085/next",
    "http://127.0.0.1:1234/callback?code=ok",
  ]);
});

test("REQ-AUTH-02 open prints the authorization URL", async () => {
  const write = vi.fn();
  await createOpenBrowser(write).open(
    "https://example.org/authorize",
    new AbortController().signal,
  );
  expect(write).toHaveBeenCalledWith(expect.stringContaining("https://example.org/authorize"));
});

test("REQ-AUTH-02 headless rejects an authorization redirect without a location", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 302 }));
  await expect(
    createHeadlessBrowser(fetcher).open(
      "https://id.example/authorize",
      new AbortController().signal,
    ),
  ).rejects.toThrow("no location");
});
