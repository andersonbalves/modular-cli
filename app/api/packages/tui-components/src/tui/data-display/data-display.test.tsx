import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { TerminalProvider } from "../providers/TerminalProvider.js";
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
});
