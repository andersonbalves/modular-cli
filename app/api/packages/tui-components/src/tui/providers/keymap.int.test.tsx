import { renderToString, Text } from "ink";
import { render } from "ink-testing-library";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import type { CliError } from "@modular-cli/sdk";
import type { KeyConflict } from "../../domain/keymap/resolve-bindings.js";
import { KeymapProvider, useKeybindings } from "./KeymapProvider.js";
import { useCancelableAction } from "./use-cancelable-action.js";

const tick = (ms = 20): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const CTRL_C = "\u0003";
const ESC = "\u001B";

const Counter = ({ extra = {} }: { extra?: Record<string, () => void> }) => {
  const [count, setCount] = useState(0);
  useKeybindings({ x: () => setCount((value) => value + 1), ...extra });
  return <Text>count:{count}</Text>;
};

describe("REQ-TUI-04 keymap", () => {
  test("addon shortcuts run", async () => {
    const { stdin, lastFrame } = render(
      <KeymapProvider addonId="skills">
        <Counter />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("x");
    await tick();
    stdin.write("y");
    await tick();
    expect(lastFrame()).toBe("count:1");
  });

  test("an addon cannot override ctrl+c: it still cancels, and the conflict names addon and key", async () => {
    const conflicts: KeyConflict[] = [];
    const cancelled: CliError[] = [];
    const override = vi.fn();
    const { stdin } = render(
      <KeymapProvider
        addonId="skills"
        onConflict={(c) => conflicts.push(c)}
        onCancel={(e) => cancelled.push(e)}
      >
        <Counter extra={{ "ctrl+c": override, esc: override, "?": override }} />
      </KeymapProvider>,
    );
    await tick();
    expect(conflicts.map(({ addonId, key }) => `${addonId}:${key}`)).toEqual([
      "skills:ctrl+c",
      "skills:esc",
      "skills:?",
    ]);
    stdin.write(CTRL_C);
    await tick();
    expect(override).not.toHaveBeenCalled();
    expect(cancelled).toHaveLength(1);
    expect(`${cancelled[0]?.category}/${cancelled[0]?.code}`).toBe("CANCELLED/OPERATION_CANCELLED");
  });

  test("esc goes back and ? opens help", async () => {
    const onBack = vi.fn();
    const onHelp = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a" onBack={onBack} onHelp={onHelp}>
        <Counter />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("?");
    await tick();
    stdin.write(ESC);
    await tick(60);
    expect(onHelp).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test("reserved keys work with no callbacks supplied", async () => {
    const { stdin, lastFrame } = render(
      <KeymapProvider addonId="a">
        <Counter />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("?");
    stdin.write(CTRL_C);
    await tick(60);
    expect(lastFrame()).toBe("count:0");
  });

  test("hooks outside the provider fail loudly", () => {
    const Bad = () => {
      useKeybindings({});
      return null;
    };
    expect(() => renderToString(<Bad />)).toThrow(/KeymapProvider/);
  });
});

describe("REQ-TUI-04 cancel action", () => {
  const Action = ({
    onResult,
    work,
  }: {
    onResult: (r: unknown) => void;
    work: (s: AbortSignal) => Promise<unknown>;
  }) => {
    const { run } = useCancelableAction("skills");
    useState(() => {
      void run(work).then(onResult);
    });
    return <Text>running</Text>;
  };

  test("ctrl+c aborts the signal and the action resolves to CANCELLED/OPERATION_CANCELLED", async () => {
    let seen: AbortSignal | undefined;
    const results: unknown[] = [];
    const { stdin } = render(
      <KeymapProvider addonId="skills">
        <Action
          onResult={(r) => results.push(r)}
          work={(signal) => {
            seen = signal;
            return new Promise((resolve) =>
              signal.addEventListener("abort", () => resolve("late")),
            );
          }}
        />
      </KeymapProvider>,
    );
    await tick();
    expect(seen?.aborted).toBe(false);
    stdin.write(CTRL_C);
    await tick(60);
    expect(seen?.aborted).toBe(true);
    const error = (results[0] as { error: CliError }).error;
    expect(`${error.category}/${error.code}`).toBe("CANCELLED/OPERATION_CANCELLED");
  });

  test("a normal completion is Ok and a throw is UNEXPECTED_FAILURE", async () => {
    const results: { isOk(): boolean; error?: CliError; value?: unknown }[] = [];
    render(
      <KeymapProvider addonId="skills">
        <Action onResult={(r) => results.push(r as never)} work={async () => 7} />
        <Action
          onResult={(r) => results.push(r as never)}
          work={async () => {
            throw new Error("boom");
          }}
        />
      </KeymapProvider>,
    );
    await tick(60);
    expect(results[0]?.value).toBe(7);
    expect(results[1]?.error?.code).toBe("UNEXPECTED_FAILURE");
    expect(results[1]?.error?.message).toBe("Erro inesperado em skills.");
  });

  test("a throw caused by the abort is a cancellation, not a failure", async () => {
    const results: { error?: CliError }[] = [];
    const { stdin } = render(
      <KeymapProvider addonId="skills">
        <Action
          onResult={(r) => results.push(r as never)}
          work={(signal) =>
            new Promise((_resolve, reject) =>
              signal.addEventListener("abort", () => reject(new Error("aborted"))),
            )
          }
        />
      </KeymapProvider>,
    );
    await tick();
    stdin.write(CTRL_C);
    await tick(60);
    expect(results[0]?.error?.code).toBe("OPERATION_CANCELLED");
  });
});
