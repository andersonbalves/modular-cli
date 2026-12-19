import { PassThrough } from "node:stream";
import type { TuiViewProps } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { Text } from "ink";
import { useEffect } from "react";
import { describe, expect, test, vi } from "vitest";
import { useScreen } from "../providers/TerminalProvider.js";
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

const ENTER_ALT = "\u001B[?1049h";
const LEAVE_ALT = "\u001B[?1049l";

/** A terminal that records what Ink writes. */
const tty = () => {
  const written: string[] = [];
  const stream = Object.assign(new PassThrough(), { columns: 80, rows: 24, isTTY: true });
  stream.on("data", (chunk: Buffer) => written.push(chunk.toString()));
  return { stream: stream as unknown as NodeJS.WriteStream, written };
};

const ReportsScreen = ({ onExit }: TuiViewProps) => {
  const { fullScreen } = useScreen();
  useEffect(() => {
    const timer = setTimeout(() => onExit(fullScreen ? 0 : 3), 20);
    return () => clearTimeout(timer);
  }, [fullScreen, onExit]);
  return <Text>tela</Text>;
};

describe("REQ-TUI-16 full-screen mount", () => {
  test("the view knows it is full screen; inline by default", async () => {
    expect(await mount(ReportsScreen as MountTuiOptions["view"], { fullScreen: true })).toBe(0);
    expect(await mount(ReportsScreen as MountTuiOptions["view"])).toBe(3);
  });

  // Ink draws inline in CI (`is-in-ci`), so the escape sequences can only be seen outside it.
  test.skipIf(Boolean(process.env["CI"]))(
    "enters the alternate screen and leaves it when the view exits",
    async () => {
      const terminal = tty();
      await mount(ReportsScreen as MountTuiOptions["view"], {
        fullScreen: true,
        stdout: terminal.stream,
      });
      const output = terminal.written.join("");
      expect(output).toContain(ENTER_ALT);
      expect(output.lastIndexOf(LEAVE_ALT)).toBeGreaterThan(output.indexOf(ENTER_ALT));
    },
  );
});

/** Mounts a view on a terminal of the given size and returns the last frame Ink drew, as lines. */
const frameOf = async (
  view: MountTuiOptions["view"],
  options: Partial<MountTuiOptions> = {},
  rows = 24,
): Promise<string[]> => {
  const chunks: string[] = [];
  const stream = Object.assign(new PassThrough(), { columns: 40, rows, isTTY: false });
  stream.on("data", (chunk: Buffer) => chunks.push(chunk.toString()));
  await mount(view, { stdout: stream as unknown as NodeJS.WriteStream, ...options });
  return (chunks.at(-1) ?? "").replace(/\n$/u, "").split("\n");
};

const Body = ({ onExit }: TuiViewProps) => {
  const { rows } = useScreen();
  useEffect(() => onExit(0), [onExit]);
  return <Text>{`corpo ${rows}`}</Text>;
};

describe("REQ-TUI-19 Host frame header", () => {
  test("the header is the first row and the view starts on the second", async () => {
    const lines = await frameOf(Body as MountTuiOptions["view"], { addonId: "devin" });
    expect(lines.slice(0, 2)).toEqual(["devin", "corpo 23"]);
  });

  test("a subcommand shows the rest of its path", async () => {
    const lines = await frameOf(Body as MountTuiOptions["view"], {
      addonId: "config",
      commandPath: ["config", "set"],
    });
    expect(lines[0]).toBe("config › set");
  });

  test("the header is cut to the terminal width", async () => {
    const lines = await frameOf(Body as MountTuiOptions["view"], { addonId: "x".repeat(60) });
    expect(lines[0]).toBe("x".repeat(40));
  });

  test("the header survives a view that throws", async () => {
    const silence = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const lines = await frameOf(Broken as MountTuiOptions["view"], { addonId: "devin" });
    silence.mockRestore();
    expect(lines[0]).toBe("devin");
  });
});

describe("REQ-TUI-20 Reserved Host footer", () => {
  test("useScreen reports the body: the terminal's rows less the header", async () => {
    const lines = await frameOf(Body as MountTuiOptions["view"], { fullScreen: true }, 30);
    expect(lines[1]).toBe("corpo 29");
  });

  test("an empty footer takes no row: the frame fills the terminal exactly", async () => {
    const lines = await frameOf(Body as MountTuiOptions["view"], { fullScreen: true }, 30);
    expect(lines).toHaveLength(30);
  });
});
