import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { TerminalProvider, useTerminalColumns } from "./TerminalProvider.js";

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
