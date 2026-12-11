import fc from "fast-check";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import {
  Badge,
  DataTable,
  Spinner,
  StatusAlert,
  Text,
  TreeView,
} from "./data-display/data-display.js";
import { Divider, KeyHintBar, Panel, Row, Stack } from "./layout/layout.js";
import { TerminalProvider } from "./providers/TerminalProvider.js";
import { renderToString } from "./runtime/render-to-string.js";

const lines = (text: string): string[] => text.split("\n");
const visibleLength = (line: string): number => [...line].length;

describe("REQ-TUI-05 layout components", () => {
  test("Stack puts children one under another, Row side by side", () => {
    expect(
      lines(
        renderToString(
          <Stack>
            <Text>a</Text>
            <Text>b</Text>
          </Stack>,
        ),
      ),
    ).toEqual(["a", "b"]);
    expect(
      renderToString(
        <Row gap={2}>
          <Text>a</Text>
          <Text>b</Text>
        </Row>,
      ),
    ).toBe("a  b");
    expect(
      lines(
        renderToString(
          <Stack gap={1}>
            <Text>a</Text>
            <Text>b</Text>
          </Stack>,
        ),
      ),
    ).toEqual(["a", "", "b"]);
  });

  test("Panel draws a titled border", () => {
    const output = renderToString(
      <Panel title="Skills">
        <Text>conteúdo</Text>
      </Panel>,
      { columns: 30, colorEnabled: false },
    );
    expect(output).toContain("Skills");
    expect(output).toContain("conteúdo");
    expect(output).toContain("╭");
    expect(
      renderToString(
        <Panel>
          <Text>x</Text>
        </Panel>,
        { colorEnabled: false },
      ),
    ).not.toContain("undefined");
  });

  test("Divider spans the width", () => {
    const [rule] = lines(renderToString(<Divider />, { columns: 12, colorEnabled: false }));
    expect(rule).toBe("─".repeat(12));
  });

  test("KeyHintBar lists keys and labels", () => {
    const output = renderToString(
      <KeyHintBar
        hints={[
          { key: "enter", label: "confirmar" },
          { key: "esc", label: "voltar" },
        ]}
      />,
      {
        colorEnabled: false,
      },
    );
    expect(output).toBe("enter confirmar  esc voltar");
  });
});

describe("REQ-TUI-05 data display components", () => {
  test("Text, Badge and TreeView", () => {
    expect(renderToString(<Text tone="status.error">falhou</Text>, { colorEnabled: false })).toBe(
      "falhou",
    );
    expect(renderToString(<Badge kind="success">ok</Badge>, { colorEnabled: false })).toBe("[ok]");
    expect(renderToString(<Badge>novo</Badge>, { colorEnabled: false })).toBe("[novo]");
    expect(
      lines(
        renderToString(<TreeView nodes={[{ label: "a", children: [{ label: "b" }] }]} />, {
          colorEnabled: false,
        }),
      ),
    ).toEqual(["└─ a", "   └─ b"]);
  });

  test("StatusAlert has a symbol and a PT-BR label for each kind", () => {
    const output = (kind: "success" | "error" | "warning" | "info") =>
      renderToString(<StatusAlert kind={kind}>mensagem</StatusAlert>, { colorEnabled: false });
    expect(output("success")).toBe("✔ Sucesso: mensagem");
    expect(output("error")).toBe("✖ Erro: mensagem");
    expect(output("warning")).toBe("▲ Aviso: mensagem");
    expect(output("info")).toBe("ℹ Info: mensagem");
  });

  test("Spinner shows a frame and the label, and animates", async () => {
    const { lastFrame, unmount } = render(<Spinner label="Carregando" />);
    expect(lastFrame()).toMatch(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] Carregando$/);
    const first = lastFrame();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(lastFrame()).not.toBe(first);
    unmount();
    expect(renderToString(<Spinner />, { colorEnabled: false })).toMatch(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/);
  });

  test("DataTable renders header, rule and rows", () => {
    const output = renderToString(
      <DataTable
        columns={[
          { key: "name", header: "Nome" },
          { key: "n", header: "Qtd" },
        ]}
        rows={[{ name: "alpha", n: 2 }]}
      />,
      { colorEnabled: false },
    );
    expect(lines(output)).toEqual(["Nome   Qtd", "─────  ───", "alpha  2"]);
  });

  test("DataTable render test at several widths", () => {
    const columns = [
      { key: "name", header: "Nome" },
      { key: "description", header: "Descrição" },
    ];
    const rows = [
      { name: "modular-cli-skills", description: "Gerencia as skills instaladas na máquina" },
    ];
    for (const width of [20, 40, 80, 120]) {
      const output = renderToString(<DataTable columns={columns} rows={rows} />, {
        columns: width,
        colorEnabled: false,
      });
      for (const line of lines(output)) expect(visibleLength(line)).toBeLessThanOrEqual(width);
    }
    expect(
      renderToString(<DataTable columns={columns} rows={rows} />, {
        columns: 20,
        colorEnabled: false,
      }),
    ).toContain("…");
  });

  test("property: no rendered table line exceeds the terminal width", () => {
    const cell = fc.oneof(
      fc.string({ unit: "grapheme-ascii", maxLength: 30 }),
      fc.integer(),
      fc.boolean(),
    );
    fc.assert(
      fc.property(
        fc.array(fc.record({ a: cell, b: cell, c: cell }), { maxLength: 6 }),
        fc.integer({ min: 12, max: 120 }),
        (rows, width) => {
          const output = renderToString(
            <DataTable
              columns={[
                { key: "a", header: "A" },
                { key: "b", header: "B" },
                { key: "c", header: "C" },
              ]}
              rows={rows}
            />,
            { columns: width, colorEnabled: false },
          );
          for (const line of lines(output)) expect(visibleLength(line)).toBeLessThanOrEqual(width);
        },
      ),
      { numRuns: 60 },
    );
  });

  test("DataTable takes an explicit width and the live terminal width otherwise", () => {
    const columns = [{ key: "a", header: "Coluna longa" }];
    const rows = [{ a: "x".repeat(50) }];
    const explicit = renderToString(<DataTable columns={columns} rows={rows} width={10} />, {
      colorEnabled: false,
    });
    expect(lines(explicit).every((line) => visibleLength(line) <= 10)).toBe(true);
    const { lastFrame } = render(
      <TerminalProvider columns={15}>
        <DataTable columns={columns} rows={rows} />
      </TerminalProvider>,
    );
    expect((lastFrame() ?? "").split("\n").every((line) => visibleLength(line) <= 15)).toBe(true);
  });
});
