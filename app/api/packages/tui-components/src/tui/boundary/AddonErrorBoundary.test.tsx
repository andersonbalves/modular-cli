import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { Text } from "../data-display/data-display.js";
import { AddonErrorBoundary } from "./AddonErrorBoundary.js";

const Broken = (): never => {
  throw new Error("boom");
};

describe("REQ-TUI-06 AddonErrorBoundary", () => {
  test("renders its children", () => {
    const { lastFrame } = render(
      <AddonErrorBoundary addonId="skills">
        <Text>ok</Text>
      </AddonErrorBoundary>,
    );
    expect(lastFrame()).toBe("ok");
  });

  test("shows the failure panel and reports the unexpected failure", () => {
    const onError = vi.fn();
    const silence = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { lastFrame } = render(
      <AddonErrorBoundary addonId="skills" onError={onError}>
        <Broken />
      </AddonErrorBoundary>,
    );
    silence.mockRestore();
    expect(lastFrame()).toContain('Falha no addon "skills"');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ category: "INTERNAL" }));
  });
});
