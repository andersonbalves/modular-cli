import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { KeymapProvider } from "./KeymapProvider.js";
import { useCancelableAction, type CancelableAction } from "./use-cancelable-action.js";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));

const mount = () => {
  let action: CancelableAction | undefined;
  const View = () => {
    action = useCancelableAction("a");
    return <Text>view</Text>;
  };
  const { stdin } = render(
    <KeymapProvider addonId="a">
      <View />
    </KeymapProvider>,
  );
  return { stdin, action: () => action! };
};

describe("REQ-TUI-04 useCancelableAction", () => {
  test("returns the value, and an unexpected failure for a throw", async () => {
    const { action } = mount();
    expect((await action().run(async () => 1))._unsafeUnwrap()).toBe(1);
    const failed = await action().run(async () => {
      throw new Error("x");
    });
    expect(failed._unsafeUnwrapErr().category).toBe("INTERNAL");
  });

  test("after ctrl+c every outcome is a cancellation", async () => {
    const { stdin, action } = mount();
    await tick();
    stdin.write("\u0003");
    await tick();
    const ok = await action().run(async () => 1);
    const thrown = await action().run(async () => {
      throw new Error("x");
    });
    expect([ok, thrown].map((r) => r._unsafeUnwrapErr().category)).toEqual([
      "CANCELLED",
      "CANCELLED",
    ]);
  });
});
