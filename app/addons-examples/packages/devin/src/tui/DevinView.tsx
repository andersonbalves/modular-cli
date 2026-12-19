import { AgentChatView, type AgentExtension } from "@modular-cli/agent-client";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { StatusAlert } from "@modular-cli/tui-components";
import { useEffect, useMemo } from "react";
import { withDevinHints } from "../domain/devin-hints.js";
import { planChat } from "../domain/chat-plan.js";

/**
 * Devin's `_cognition.ai/*` extensions the addon does not use are ignored; without `onExtRequest`
 * the ACP connection answers their requests with method-not-found (REQ-DEVIN-05).
 */
export const devinExtension: AgentExtension = {
  onExtNotification: () => undefined,
};

/** `devin [prompt...]`: Devin's chat in the CLI's TUI (REQ-DEVIN-02, REQ-DEVIN-03). */
export const View = ({ input, context, onExit }: TuiViewProps) => {
  const plan = useMemo(
    () => planChat(input, context.config.getAddonSettings()["binaryPath"]),
    [input, context],
  );
  const process = useMemo(() => withDevinHints(context.process), [context]);

  useEffect(() => {
    if (plan.isErr()) onExit(exitCodeOf(plan.error));
  }, [plan, onExit]);

  if (plan.isErr()) {
    return <StatusAlert kind="error">{`${plan.error.code}: ${plan.error.message}`}</StatusAlert>;
  }
  const { start, open, initialPrompt } = plan.value;
  return (
    <AgentChatView
      process={process}
      agentName="Devin"
      start={start}
      cwd={globalThis.process.cwd()}
      client={{ name: "modular-cli-devin", version: "0.2.0" }}
      open={open}
      {...(initialPrompt === undefined ? {} : { initialPrompt })}
      extension={devinExtension}
      onDone={(result) => onExit(result.isOk() ? 0 : exitCodeOf(result.error))}
    />
  );
};
