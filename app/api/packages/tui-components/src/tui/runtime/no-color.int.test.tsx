import { describe, expect, test, vi } from "vitest";

// Force color support on so that the absence of ANSI codes below comes from our tokens, not from chalk.
vi.hoisted(() => {
  process.env["FORCE_COLOR"] = "3";
});

import { ANSI_COLOR as COLOR } from "../../../test/ansi.js";
import { StatusAlert, Text } from "../data-display/data-display.js";
import { Panel } from "../layout/layout.js";
import { renderToString } from "./render-to-string.js";

describe("REQ-TUI-03 monochrome output", () => {
  test("with colors on, tokens produce ANSI color codes (the check below is meaningful)", () => {
    expect(
      renderToString(<StatusAlert kind="error">falha</StatusAlert>, { colorEnabled: true }),
    ).toMatch(COLOR);
  });

  test("NO_COLOR=1: a StatusAlert of kind error has no ANSI color codes and an error marker text", () => {
    const output = renderToString(<StatusAlert kind="error">falha</StatusAlert>, {
      env: { NO_COLOR: "1" },
    });
    expect(output).not.toMatch(COLOR);
    expect(output).toContain("✖ Erro:");
    expect(output).toContain("falha");
  });

  test("NO_COLOR also drops the color of borders and every other styled component", () => {
    const output = renderToString(
      <Panel title="Título" tone="status.error">
        <Text tone="accent" bold>
          destaque
        </Text>
      </Panel>,
      { env: { NO_COLOR: "1" } },
    );
    expect(output).not.toMatch(COLOR);
  });

  test("an empty NO_COLOR does not disable color", () => {
    expect(
      renderToString(<StatusAlert kind="error">x</StatusAlert>, { env: { NO_COLOR: "" } }),
    ).toMatch(COLOR);
  });

  test("process.env is used when no env is given", () => {
    vi.stubEnv("NO_COLOR", "1");
    try {
      expect(renderToString(<StatusAlert kind="error">x</StatusAlert>)).not.toMatch(COLOR);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
