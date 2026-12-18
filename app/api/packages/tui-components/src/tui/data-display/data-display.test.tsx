import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { renderBlocks } from "@modular-cli/ui-core";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { renderToString } from "../runtime/render-to-string.js";
import { Badge, DataTable, Spinner, StatusAlert, Text, TreeView } from "./data-display.js";

describe("REQ-TUI-03/05 data display", () => {
  test("Text, Badge and StatusAlert say their meaning in text", () => {
    expect(render(<Text bold>oi</Text>).lastFrame()).toBe("oi");
    expect(render(<Badge>novo</Badge>).lastFrame()).toBe("[novo]");
    expect(render(<Badge kind="error">x</Badge>).lastFrame()).toBe("[x]");
    expect(render(<StatusAlert kind="warning">disco</StatusAlert>).lastFrame()).toBe(
      "▲ Aviso: disco",
    );
  });

  test("Spinner shows a frame and the optional label", () => {
    const labelled = render(<Spinner label="lendo" />);
    expect(labelled.lastFrame()).toBe("⠋ lendo");
    labelled.unmount();
    const bare = render(<Spinner />);
    expect(bare.lastFrame()).toBe("⠋");
    bare.unmount();
  });

  test("DataTable fits the given width or the terminal", () => {
    const columns = [{ key: "name", header: "Nome" }];
    const rows = [{ name: "abcdefghij" }];
    expect(render(<DataTable columns={columns} rows={rows} width={5} />).lastFrame()).toContain(
      "abcd…",
    );
    const fixed = render(
      <TerminalProvider columns={8}>
        <DataTable columns={columns} rows={rows} />
      </TerminalProvider>,
    );
    expect(fixed.lastFrame()).toContain("abcdefg…");
  });

  test("TreeView draws one line per node", () => {
    const nodes = [{ label: "a", children: [{ label: "b" }] }];
    expect(render(<TreeView nodes={nodes} />).lastFrame()).toBe("└─ a\n   └─ b");
  });

  test("REQ-VIS-03 StatusAlert wraps a long text under its first word, like the status block", () => {
    const text = "tudo certo por aqui, sem mais nada a dizer";
    const frame = renderToString(<StatusAlert kind="success">{text}</StatusAlert>, {
      columns: 24,
      colorEnabled: false,
    });
    const expected = renderBlocks([{ kind: "status", level: "success", text }], { width: 24 });
    expect(frame.split("\n").map((line) => line.trimEnd())).toEqual(expected.split("\n"));
    for (const line of frame.split("\n")) expect([...line].length).toBeLessThanOrEqual(24);
  });
});
