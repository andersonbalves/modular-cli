import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { TerminalProvider, useScreen, useTerminalColumns } from "./TerminalProvider.js";

const Columns = () => <Text>{useTerminalColumns()}</Text>;

describe("REQ-TUI-05 terminal width", () => {
  test("uses the fixed width inside the provider and Ink's outside", () => {
    const fixed = render(
      <TerminalProvider columns={42}>
        <Columns />
      </TerminalProvider>,
    );
    expect(fixed.lastFrame()).toBe("42");
    expect(Number(render(<Columns />).lastFrame())).toBeGreaterThan(0);
  });
});

const Screen = () => {
  const { fullScreen, rows, columns } = useScreen();
  return <Text>{`${fullScreen} ${rows} ${columns}`}</Text>;
};

describe("REQ-TUI-16 screen information", () => {
  test("inline by default; nested providers keep what they do not set", () => {
    expect(render(<Screen />).lastFrame()).toMatch(/^false \d+ \d+$/u);
    const nested = render(
      <TerminalProvider fullScreen rows={30}>
        <TerminalProvider columns={100}>
          <Screen />
        </TerminalProvider>
      </TerminalProvider>,
    );
    expect(nested.lastFrame()).toBe("true 30 100");
  });

  test("rows are the terminal's less the rows the Host frame reserves", () => {
    const framed = render(
      <TerminalProvider rows={30} reservedRows={1}>
        <Screen />
      </TerminalProvider>,
    );
    expect(framed.lastFrame()).toMatch(/^false 29 \d+$/u);
  });
});
