import { describe, expect, test, vi } from "vitest";
import { launchGroupSelector } from "./launch-root-shell.js";

const ink = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("ink", async (original) => ({ ...(await original<typeof import("ink")>()), ...ink }));

const choosing = (result: unknown) => {
  const unmount = vi.fn();
  ink.render.mockImplementation((tree: any) => {
    const selector = tree.props.children;
    queueMicrotask(() => selector.props.onDone(result));
    return { unmount, waitUntilExit: () => new Promise((resolve) => setTimeout(resolve, 0)) };
  });
  return unmount;
};
const request = (runPath: () => Promise<number>) =>
  ({ tree: [], path: ["a"], theme: "dark", runPath }) as never;

describe("REQ-CMD-04 group selector host", () => {
  test("runs the chosen command after the selector is gone", async () => {
    const unmount = choosing({ kind: "run", path: ["a", "b"] });
    const runPath = vi.fn(async () => 4);
    expect(await launchGroupSelector(request(runPath))).toBe(4);
    expect(runPath).toHaveBeenCalledWith(["a", "b"]);
    expect(unmount).toHaveBeenCalledOnce();
  });

  test("returns the selector's exit code when nothing was chosen", async () => {
    choosing({ kind: "exit", exitCode: 130 });
    const runPath = vi.fn(async () => 0);
    expect(await launchGroupSelector(request(runPath))).toBe(130);
    expect(runPath).not.toHaveBeenCalled();
  });
});
