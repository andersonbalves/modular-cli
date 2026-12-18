import { describe, expect, test, vi } from "vitest";
import { askPathConsent } from "./launch-path-consent.js";

const ink = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("ink", async (original) => ({ ...(await original<typeof import("ink")>()), ...ink }));

const answering = (value: boolean) => {
  const unmount = vi.fn();
  ink.render.mockImplementation((tree: any) => {
    const consent = tree.props.children;
    queueMicrotask(() => {
      consent.props.onDone(value);
      consent.props.onDone(!value);
    });
    return { unmount, waitUntilExit: () => new Promise((resolve) => setTimeout(resolve, 0)) };
  });
  return unmount;
};

describe("REQ-INSTL PATH consent prompt", () => {
  test.each([true, false])("resolves with the first answer (%s)", async (value) => {
    const unmount = answering(value);
    expect(await askPathConsent("/bin")).toBe(value);
    expect(unmount).toHaveBeenCalledOnce();
    expect(ink.render.mock.calls.at(-1)?.[1]).toMatchObject({ stdout: process.stderr });
  });
});
