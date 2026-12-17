import { PassThrough } from "node:stream";
import type { TuiViewProps } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { Text } from "ink";
import { useEffect } from "react";
import { describe, expect, test, vi } from "vitest";
import { mountTui, type MountTuiOptions } from "./mount-tui.js";

// Real streams: Ink waits for their write callbacks before resolving.
const stdout = () =>
  Object.assign(new PassThrough().resume(), {
    columns: 80,
    rows: 24,
    isTTY: false,
  }) as unknown as NodeJS.WriteStream;

const stdin = () =>
  Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: () => undefined,
    ref: () => undefined,
    unref: () => undefined,
  }) as unknown as NodeJS.ReadStream;

const mount = (view: MountTuiOptions["view"], options: Partial<MountTuiOptions> = {}) =>
  mountTui({
    addonId: "a",
    view,
    input: { args: {}, options: {} },
    context: createTestContext(),
    stdout: stdout(),
    stdin: stdin(),
    env: {},
    ...options,
  });

const Exits = ({ onExit }: TuiViewProps) => {
  useEffect(() => onExit(7), [onExit]);
  return <Text>view</Text>;
};

const Broken = (): never => {
  throw new Error("boom");
};

describe("REQ-TUI-07 mountTui", () => {
  test("resolves with the exit code the view asks for", async () => {
    expect(await mount(Exits as MountTuiOptions["view"])).toBe(7);
  });

  test("a render error resolves 1 and is reported", async () => {
    const onError = vi.fn();
    const silence = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await mount(Broken as MountTuiOptions["view"], { onError })).toBe(1);
    silence.mockRestore();
    expect(onError).toHaveBeenCalledOnce();
  });
});
