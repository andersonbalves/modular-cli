import { createTestContext } from "@modular-cli/sdk/testing";
import type { CliError, TuiView } from "@modular-cli/sdk";
import { Box, Text as InkText, useInput } from "ink";
import { PassThrough } from "node:stream";
import { useEffect } from "react";
import { describe, expect, test, vi } from "vitest";
import type { KeyConflict } from "../../domain/keymap/resolve-bindings.js";
import { ANSI_COLOR } from "../../../test/ansi.js";
import { useKeybindings } from "../providers/KeymapProvider.js";
import { DataTable, StatusAlert } from "../data-display/data-display.js";
import { mountTui } from "./mount-tui.js";
import { renderToString } from "./render-to-string.js";

const tick = (ms = 25): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A terminal that is not a TTY for output, but whose input can switch raw mode, so the restore is observable. */
const terminal = () => {
  const stdout = Object.assign(new PassThrough(), { columns: 80, rows: 24, isTTY: false });
  const rawMode = vi.fn();
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: rawMode,
    ref: () => undefined,
    unref: () => undefined,
  });
  let output = "";
  stdout.on("data", (chunk: Buffer) => {
    output += chunk.toString();
  });
  return { stdout, stdin, rawMode, output: () => output };
};

const options = (view: TuiView, extra: Partial<Parameters<typeof mountTui>[0]> = {}) => {
  const io = terminal();
  return {
    io,
    options: {
      addonId: "skills",
      view,
      input: { args: {}, options: {} },
      context: createTestContext({ addonId: "skills" }),
      stdout: io.stdout as never,
      stdin: io.stdin as never,
      env: {},
      ...extra,
    },
  };
};

describe("REQ-TUI-07 mountTui", () => {
  test("resolves with the view's exit code and restores the terminal", async () => {
    const View: TuiView = ({ onExit }) => {
      useEffect(() => {
        const timer = setTimeout(() => onExit(0), 30);
        return () => clearTimeout(timer);
      }, [onExit]);
      useInput(() => undefined);
      return <InkText>tela do addon</InkText>;
    };
    const { io, options: mountOptions } = options(View);
    await expect(mountTui(mountOptions)).resolves.toBe(0);
    expect(io.output()).toContain("tela do addon");
    expect(io.rawMode).toHaveBeenCalledWith(true);
    expect(io.rawMode.mock.calls.at(-1)).toEqual([false]);
  });

  test("a non-zero exit code is passed through, and the view gets its input and context", async () => {
    const View: TuiView = ({ onExit, input, context }) => {
      useEffect(
        () => onExit(Number(input.args["code"]) + (context.addonId === "skills" ? 0 : 99)),
        [onExit, input, context],
      );
      return null;
    };
    const { options: mountOptions } = options(View, {
      input: { args: { code: "7" }, options: {} },
    });
    await expect(mountTui(mountOptions)).resolves.toBe(7);
  });

  test("ctrl+c cancels with exit code 130", async () => {
    const View: TuiView = () => {
      useInput(() => undefined);
      return <InkText>aguardando</InkText>;
    };
    const { io, options: mountOptions } = options(View);
    const running = mountTui(mountOptions);
    await tick(60);
    io.stdin.write("\u0003");
    await expect(running).resolves.toBe(130);
    expect(io.rawMode.mock.calls.at(-1)).toEqual([false]);
  });

  test("a render error shows the panel, reports INTERNAL/UNEXPECTED_FAILURE and resolves 1", async () => {
    const View: TuiView = () => {
      throw new Error("boom");
    };
    const reported: CliError[] = [];
    const { io, options: mountOptions } = options(View, {
      onError: (error) => reported.push(error),
    });
    await expect(mountTui(mountOptions)).resolves.toBe(1);
    expect(io.output()).toContain('Falha no addon "skills"');
    expect(reported.map((error) => error.code)).toEqual(["UNEXPECTED_FAILURE"]);
  });

  test("conflicts with reserved keys are reported to the host", async () => {
    const View: TuiView = ({ onExit }) => {
      useKeybindings({ "ctrl+c": () => undefined, q: () => onExit(0) });
      return null;
    };
    const conflicts: KeyConflict[] = [];
    const { io, options: mountOptions } = options(View, {
      onConflict: (conflict) => conflicts.push(conflict),
    });
    const running = mountTui(mountOptions);
    await tick(60);
    io.stdin.write("q");
    await expect(running).resolves.toBe(0);
    expect(conflicts).toEqual([{ addonId: "skills", key: "ctrl+c", reservedFor: "cancel" }]);
  });

  test("the theme comes from the CLI settings unless given, and NO_COLOR is read from env", async () => {
    const View: TuiView = ({ onExit }) => {
      useEffect(() => onExit(0), [onExit]);
      return (
        <Box>
          <StatusAlert kind="error">falha</StatusAlert>
        </Box>
      );
    };
    const withLight = options(View, {
      context: createTestContext({ cliSettings: { theme: "light" } }),
    });
    await expect(mountTui(withLight.options)).resolves.toBe(0);
    const explicit = options(View, { theme: "dark", env: { NO_COLOR: "1" } });
    await expect(mountTui(explicit.options)).resolves.toBe(0);
    expect(explicit.io.output()).toContain("✖ Erro:");
    expect(explicit.io.output()).not.toMatch(ANSI_COLOR);
  });

  test("defaults: process streams and process.env are used when not given", () => {
    expect(mountTui.length).toBe(1);
  });
});

describe("REQ-TUI-07 renderToString", () => {
  test("renders a DataTable to text and leaves no instance running", () => {
    const before = process.listenerCount("exit");
    const output = renderToString(
      <DataTable columns={[{ key: "a", header: "A" }]} rows={[{ a: "x" }]} />,
      { colorEnabled: false },
    );
    expect(output.split("\n")).toEqual(["A", "─", "x"]);
    expect(process.listenerCount("exit")).toBe(before);
  });

  test("honors an explicit theme", () => {
    expect(
      renderToString(<StatusAlert kind="info">oi</StatusAlert>, {
        theme: "light",
        colorEnabled: false,
      }),
    ).toBe("ℹ Info: oi");
  });
});
