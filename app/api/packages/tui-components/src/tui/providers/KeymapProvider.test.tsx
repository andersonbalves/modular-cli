import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import {
  KeymapProvider,
  useBackHandler,
  useKeybindings,
  useKeymapSignal,
  useTextCapture,
} from "./KeymapProvider.js";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));

const View = ({
  handlers,
  capture = false,
  onSignal,
}: {
  readonly handlers: Record<string, () => void>;
  readonly capture?: boolean;
  readonly onSignal?: (signal: AbortSignal) => void;
}) => {
  useKeybindings(handlers);
  useTextCapture(capture);
  onSignal?.(useKeymapSignal());
  return <Text>view</Text>;
};

describe("REQ-TUI-04 KeymapProvider", () => {
  test("runs addon shortcuts and reports reserved registrations", async () => {
    const run = vi.fn();
    const stolen = vi.fn();
    const onConflict = vi.fn();
    const onBack = vi.fn();
    const onHelp = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a" onConflict={onConflict} onBack={onBack} onHelp={onHelp}>
        <View handlers={{ x: run, esc: stolen }} />
      </KeymapProvider>,
    );
    await tick();
    for (const key of ["x", "?", "\u001B"]) {
      stdin.write(key);
      await tick();
    }
    expect(run).toHaveBeenCalledOnce();
    expect(onHelp).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledOnce();
    expect(stolen).not.toHaveBeenCalled();
    expect(onConflict).toHaveBeenCalledWith({ addonId: "a", key: "esc", reservedFor: "back" });
  });

  test("ctrl+c aborts the signal; a focused field keeps ?", async () => {
    const onCancel = vi.fn();
    const onHelp = vi.fn();
    let signal: AbortSignal | undefined;
    const { stdin } = render(
      <KeymapProvider addonId="a" onCancel={onCancel} onHelp={onHelp}>
        <View handlers={{}} capture onSignal={(value) => (signal = value)} />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("?");
    await tick();
    stdin.write("\u0003");
    await tick();
    expect(onHelp).not.toHaveBeenCalled();
    expect(signal?.aborted).toBe(true);
    expect(onCancel).toHaveBeenCalledWith(expect.objectContaining({ category: "CANCELLED" }));
  });
});

const Back = ({ run, active = true }: { readonly run: () => void; readonly active?: boolean }) => {
  useBackHandler(run, active);
  return <Text>back</Text>;
};

describe("REQ-TUI-04 back handlers", () => {
  test("the active handler runs once and onBack does not", async () => {
    const run = vi.fn();
    const onBack = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a" onBack={onBack}>
        <Back run={run} />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("\u001B");
    await tick();
    expect(run).toHaveBeenCalledOnce();
    expect(onBack).not.toHaveBeenCalled();
  });

  test("nested: only the most recent handler runs, and the outer returns after unmount", async () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const Tree = ({ open }: { readonly open: boolean }) => (
      <KeymapProvider addonId="a">
        <Back run={outer} />
        {open ? <Back run={inner} /> : null}
      </KeymapProvider>
    );
    const { stdin, rerender } = render(<Tree open />);
    await tick();
    stdin.write("\u001B");
    await tick();
    expect(inner).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
    rerender(<Tree open={false} />);
    await tick();
    stdin.write("\u001B");
    await tick();
    expect(outer).toHaveBeenCalledOnce();
  });

  test("an inactive handler is skipped", async () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a">
        <Back run={outer} />
        <Back run={inner} active={false} />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("\u001B");
    await tick();
    expect(outer).toHaveBeenCalledOnce();
    expect(inner).not.toHaveBeenCalled();
  });

  test("empty stack does nothing without onBack, and ctrl+c still cancels", async () => {
    const onCancel = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a" onCancel={onCancel}>
        <Text>x</Text>
      </KeymapProvider>,
    );
    await tick();
    stdin.write("\u001B");
    await tick();
    stdin.write("\u0003");
    await tick();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
