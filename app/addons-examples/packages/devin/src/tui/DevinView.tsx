import { AgentChatView, type AgentExtension } from "@modular-cli/agent-client";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";
import { StatusAlert } from "@modular-cli/tui-components";
import { useEffect, useMemo } from "react";
import { withDevinHints } from "../domain/devin-hints.js";
import { planChat } from "../domain/chat-plan.js";
import {
  matchMentions,
  toDevinMention,
  type ListEntries,
  type LocalEntry,
} from "../domain/mentions.js";

const LISTING_TTL_MS = 5000;

/**
 * Devin's `_cognition.ai/*` extensions the addon does not use are ignored; without `onExtRequest`
 * the ACP connection answers their requests with method-not-found (REQ-DEVIN-05). `@` lists local
 * files and directories and sends `@<absolute path>` text (REQ-DEVIN-04).
 */
export const devinExtension = (cwd: string, list: ListEntries): AgentExtension => {
  // One listing serves the keystrokes of a few seconds; a longer pause lists again.
  let cached: { at: number; entries: Promise<readonly LocalEntry[]> } | undefined;
  return {
    onExtNotification: () => undefined,
    mentions: {
      search: async (query, signal) => {
        if (cached === undefined || Date.now() - cached.at > LISTING_TTL_MS) {
          cached = { at: Date.now(), entries: list(cwd, signal) };
        }
        return matchMentions(await cached.entries, query);
      },
      encode: (item) => ({ kind: "text", replacement: toDevinMention(cwd, item.label) }),
    },
  };
};

/** `devin [prompt...]`: Devin's chat in the CLI's TUI (REQ-DEVIN-02..04); `list` is the shell's file listing. */
export const createView =
  (list: ListEntries) =>
  ({ input, context, onExit }: TuiViewProps) => {
    const cwd = globalThis.process.cwd();
    const extension = useMemo(() => devinExtension(cwd, list), [cwd]);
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
        cwd={cwd}
        client={{ name: "modular-cli-devin", version: "0.2.0" }}
        open={open}
        {...(initialPrompt === undefined ? {} : { initialPrompt })}
        extension={extension}
        onDone={(result) => onExit(result.isOk() ? 0 : exitCodeOf(result.error))}
      />
    );
  };
