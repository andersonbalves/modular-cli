import { Text } from "ink";
import { describe, expect, test } from "vitest";
import { useTerminalColumns } from "../providers/TerminalProvider.js";
import { useTheme } from "../providers/ThemeProvider.js";
import { renderToString } from "./render-to-string.js";

const Probe = () => {
  const { theme, colorEnabled } = useTheme();
  return <Text>{`${useTerminalColumns()} ${theme} ${colorEnabled}`}</Text>;
};

describe("REQ-TUI-03/07 renderToString", () => {
  test("renders once with the default width and NO_COLOR from the environment", () => {
    expect(renderToString(<Probe />, { env: {} })).toBe("80 dark true");
    expect(renderToString(<Probe />, { env: { NO_COLOR: "1" } })).toBe("80 dark false");
  });

  test("explicit options win", () => {
    const options = { columns: 30, theme: "light", colorEnabled: false, env: {} };
    expect(renderToString(<Probe />, options)).toBe("30 light false");
  });
});
