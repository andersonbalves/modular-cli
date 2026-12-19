import { createTestContext } from "@modular-cli/sdk/testing";
import { KeymapProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { Text } from "ink";
import { describe, expect, test, vi } from "vitest";
import { fakeAgent, INITIALIZED } from "../../test/fake-agent.js";
import { useAgentSession } from "./useAgentSession.js";

const Probe = ({
  process,
  onRender,
}: {
  process: ReturnType<typeof createTestContext>["process"];
  onRender: () => void;
}) => {
  const session = useAgentSession({
    process,
    agentName: "A",
    start: { executable: "devin", args: [] },
    cwd: "/w",
    client: { name: "c", version: "0" },
    signal: new AbortController().signal,
    onDone: () => undefined,
  });
  onRender();
  return (
    <Text>{`${session.screen.kind}:${session.phase}:${session.transcript.sessionId ?? "-"}`}</Text>
  );
};

describe("REQ-AGENT-01 useAgentSession", () => {
  test("starts, opens a session and reaches the ready phase", async () => {
    const agent = fakeAgent(() => ({
      initialize: () => Promise.resolve(INITIALIZED),
      newSession: () => Promise.resolve({ sessionId: "s1" }),
    }));
    const { lastFrame, unmount } = render(
      <KeymapProvider addonId="a">
        <Probe
          process={createTestContext({ process: agent.handler }).process}
          onRender={() => undefined}
        />
      </KeymapProvider>,
    );
    expect(lastFrame()).toContain("starting");
    await vi.waitFor(() => expect(lastFrame()).toContain("chat:ready:s1"));
    unmount();
  });
});
