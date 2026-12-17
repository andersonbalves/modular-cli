import { expect, test } from "vitest";
import { listenForAuthCallback } from "./auth-loopback.js";

test("REQ-AUTH-02 callback listener receives a loopback request and closes", async () => {
  const listener = await listenForAuthCallback();
  try {
    const pending = listener.wait(new AbortController().signal);
    const response = await fetch(`${listener.redirectUri}?state=abc&code=xyz`);
    expect(response.status).toBe(200);
    expect(await pending).toEqual({ state: "abc", code: "xyz" });
  } finally {
    await listener.close();
  }
  await expect(fetch(listener.redirectUri)).rejects.toThrow();
});

test("REQ-AUTH-02 callback listener stops waiting on cancellation and timeout", async () => {
  for (const cancel of [true, false]) {
    const listener = await listenForAuthCallback(10);
    const controller = new AbortController();
    try {
      const pending = listener.wait(controller.signal);
      if (cancel) controller.abort();
      await expect(pending).rejects.toThrow(cancel ? "cancelled" : "timeout");
    } finally {
      await listener.close();
    }
    await expect(fetch(listener.redirectUri)).rejects.toThrow();
  }
});
