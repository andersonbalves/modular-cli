import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { useTick } from "./use-tick.js";

const Counter = ({ ms }: { readonly ms: number }) => <Text>{`tick ${useTick(ms)}`}</Text>;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("useTick", () => {
  test("REQ-SHOW-06 starts at 0 and counts up on its own", async () => {
    const app = render(<Counter ms={10} />);
    expect(app.lastFrame()).toContain("tick 0");
    await wait(80);
    expect(app.lastFrame()).not.toContain("tick 0");
    app.unmount();
  });

  test("stops counting once unmounted", async () => {
    const app = render(<Counter ms={10} />);
    app.unmount();
    const frame = app.lastFrame();
    await wait(50);
    expect(app.lastFrame()).toBe(frame);
  });
});
