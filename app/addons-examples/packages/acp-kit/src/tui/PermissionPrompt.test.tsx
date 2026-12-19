import { KeymapProvider, TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { PermissionPrompt } from "./PermissionPrompt.js";

describe("REQ-AGENT-08 PermissionPrompt", () => {
  test("shows the tool call, its command and the options; enter returns the highlighted option id", async () => {
    const onChoose = vi.fn();
    const { lastFrame, stdin } = render(
      <ThemeProvider colorEnabled={false}>
        <TerminalProvider columns={60}>
          <KeymapProvider addonId="a">
            <PermissionPrompt
              onChoose={onChoose}
              request={{
                sessionId: "s",
                toolCall: {
                  toolCallId: "t",
                  title: "Rodar",
                  kind: "execute",
                  rawInput: { command: "pnpm test" },
                },
                options: [
                  { optionId: "once", name: "Uma vez", kind: "allow_once" },
                  { optionId: "no", name: "Não", kind: "reject_once" },
                ],
              }}
            />
          </KeymapProvider>
        </TerminalProvider>
      </ThemeProvider>,
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("$ pnpm test");
    expect(frame.indexOf("Uma vez")).toBeLessThan(frame.indexOf("Não"));
    await new Promise((resolve) => setTimeout(resolve, 80));
    stdin.write("\r");
    await vi.waitFor(() => expect(onChoose).toHaveBeenCalledExactlyOnceWith("once"));
  });
});
