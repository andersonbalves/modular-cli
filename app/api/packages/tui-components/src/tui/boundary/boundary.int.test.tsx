import type { CliError } from "@modular-cli/sdk";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { Text } from "../data-display/data-display.js";
import { AddonErrorBoundary } from "./AddonErrorBoundary.js";

const tick = (ms = 25): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const Throwing = (): never => {
  throw new Error("view exploded");
};

describe("REQ-TUI-06 addon error boundary", () => {
  test("a view that throws while rendering shows a PT-BR panel with the addon id and reports UNEXPECTED_FAILURE", async () => {
    const reported: CliError[] = [];
    const { lastFrame } = render(
      <AddonErrorBoundary addonId="skills" onError={(error) => reported.push(error)}>
        <Throwing />
      </AddonErrorBoundary>,
    );
    await tick();
    expect(lastFrame()).toContain('Falha no addon "skills"');
    expect(lastFrame()).toContain("Execute novamente com --verbose e reporte o problema.");
    expect(lastFrame()).not.toContain("view exploded");
    expect(reported).toHaveLength(1);
    expect(`${reported[0]?.category}/${reported[0]?.code}`).toBe("INTERNAL/UNEXPECTED_FAILURE");
    expect(reported[0]?.cause).toEqual(new Error("view exploded"));
    expect(reported[0]?.message).toBe("Erro inesperado em skills.");
  });

  test("a healthy view renders untouched, and onError is optional", async () => {
    const { lastFrame } = render(
      <AddonErrorBoundary addonId="skills">
        <Text>tudo certo</Text>
      </AddonErrorBoundary>,
    );
    expect(lastFrame()).toBe("tudo certo");
    const failing = render(
      <AddonErrorBoundary addonId="x">
        <Throwing />
      </AddonErrorBoundary>,
    );
    await tick();
    expect(failing.lastFrame()).toContain('Falha no addon "x"');
  });
});
