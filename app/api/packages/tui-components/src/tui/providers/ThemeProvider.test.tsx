import { Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { PALETTES } from "../../domain/theme/palettes.js";
import { ThemeProvider, useTheme, useTokenStyle } from "./ThemeProvider.js";

const Probe = () => {
  const { theme, colorEnabled } = useTheme();
  const style = useTokenStyle("accent");
  return <Text>{`${theme} ${colorEnabled} ${style.color ?? "none"}`}</Text>;
};

describe("REQ-TUI-02/03 ThemeProvider", () => {
  test("defaults to dark with color", () => {
    expect(render(<Probe />).lastFrame()).toBe(`dark true ${PALETTES.dark.accent.color}`);
  });

  test("passes the theme and drops styles without color", () => {
    const light = render(
      <ThemeProvider theme="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(light.lastFrame()).toBe(`light true ${PALETTES.light.accent.color}`);
    const plain = render(
      <ThemeProvider colorEnabled={false}>
        <Probe />
      </ThemeProvider>,
    );
    expect(plain.lastFrame()).toBe("dark false none");
  });
});
