import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { initialTranscript } from "../domain/transcript/transcript.js";
import { modelOption, StatusBar } from "./StatusBar.js";

const state = {
  ...initialTranscript,
  modes: [{ id: "a", name: "Normal" }],
  currentModeId: "a",
  configOptions: [
    {
      id: "model",
      name: "Modelo",
      category: "model",
      currentValue: "m",
      options: [{ value: "m", name: "Grande", description: undefined }],
    },
  ],
};

describe("REQ-AGENT-09 StatusBar", () => {
  test("shows agent, mode and model", () => {
    const { lastFrame } = render(
      <ThemeProvider colorEnabled={false}>
        <TerminalProvider columns={80}>
          <StatusBar agentName="Agente" state={state} />
        </TerminalProvider>
      </ThemeProvider>,
    );
    expect(lastFrame()).toContain("Agente · modo: Normal · modelo: Grande");
  });

  test("modelOption finds the model by category", () => {
    expect(modelOption(state)?.id).toBe("model");
    expect(modelOption(initialTranscript)).toBeUndefined();
  });
});
