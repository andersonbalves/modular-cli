import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { Text } from "../data-display/data-display.js";
import { Collapsible } from "./Collapsible.js";

const frame = (expanded: boolean, hiddenLines?: number): string =>
  render(
    <Collapsible
      summary="Pensando"
      expanded={expanded}
      {...(hiddenLines === undefined ? {} : { hiddenLines })}
    >
      <Text>passo 1</Text>
      <Text>passo 2</Text>
    </Collapsible>,
  ).lastFrame() ?? "";

describe("REQ-TUI-15 Collapsible", () => {
  test("collapsed: only the summary, with the marker", () => {
    expect(frame(false)).toBe("▸ Pensando");
  });

  test("collapsed with a hidden-line count", () => {
    expect(frame(false, 2)).toBe("▸ Pensando (+2 linhas)");
  });

  test("toggled: children render below and the marker changes", () => {
    expect(frame(true, 2)).toBe("▾ Pensando\n  passo 1\n  passo 2");
  });
});
