import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { Divider, KeyHintBar, Panel, Row, Stack } from "./layout.js";

describe("REQ-TUI-05 layout components", () => {
  test("Stack goes down and Row goes across", () => {
    const stack = render(
      <Stack>
        <Text>a</Text>
        <Text>b</Text>
      </Stack>,
    );
    expect(stack.lastFrame()).toBe("a\nb");
    const row = render(
      <Row>
        <Text>a</Text>
        <Text>b</Text>
      </Row>,
    );
    expect(row.lastFrame()).toBe("a b");
  });

  test("Panel draws a border around its title and children", () => {
    const frame = render(
      <Panel title="Título">
        <Text>corpo</Text>
      </Panel>,
    ).lastFrame();
    expect(frame).toMatch(/╭─+╮\n│ Título +│\n│ corpo +│\n╰─+╯/);
  });

  test("Divider draws a rule and KeyHintBar lists the keys", () => {
    expect(render(<Divider />).lastFrame()).toMatch(/^─+$/);
    const hints = [
      { key: "enter", label: "confirmar" },
      { key: "esc", label: "voltar" },
    ];
    expect(render(<KeyHintBar hints={hints} />).lastFrame()).toBe("enter confirmar  esc voltar");
  });
});
