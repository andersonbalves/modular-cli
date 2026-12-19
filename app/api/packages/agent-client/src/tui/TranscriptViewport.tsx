import { Text } from "@modular-cli/tui-components";
import { Box, measureElement, useInput, type DOMElement } from "ink";
import { useEffect, useReducer, useRef, type ReactNode } from "react";
import { initialViewport, reduceViewport } from "./transcript-viewport.state.js";

/**
 * The transcript area of a full-screen chat (REQ-AGENT-14): fills the space it gets, shows the last
 * lines and scrolls with `pgup`/`pgdown` while `active`. Content beyond the area is clipped.
 */
export const TranscriptViewport = ({
  active,
  children,
}: {
  readonly active: boolean;
  readonly children?: ReactNode;
}) => {
  const area = useRef<DOMElement>(null);
  const content = useRef<DOMElement>(null);
  const [state, dispatch] = useReducer(reduceViewport, initialViewport);

  const measure = (): void => {
    if (area.current === null || content.current === null) return;
    dispatch({
      type: "measured",
      content: measureElement(content.current).height,
      viewport: measureElement(area.current).height,
    });
  };
  // Ink computes the layout when it draws, after React's effects: measure again once it has drawn.
  // The reducer ignores unchanged sizes, so this settles.
  useEffect(() => {
    measure();
    const timer = setTimeout(measure, 40);
    return () => clearTimeout(timer);
  });

  useInput(
    (_input, key) => {
      if (!key.pageUp && !key.pageDown) return;
      // The frame on screen is drawn, so its layout is current: measure before scrolling it.
      measure();
      dispatch({ type: key.pageUp ? "pageUp" : "pageDown" });
    },
    { isActive: active },
  );

  return (
    <Box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} overflow="hidden">
      <Box
        ref={area}
        flexDirection="column"
        flexGrow={1}
        flexShrink={1}
        flexBasis={0}
        justifyContent="flex-end"
        overflow="hidden"
      >
        <Box ref={content} flexDirection="column" flexShrink={0} marginBottom={-state.offset}>
          {children}
        </Box>
      </Box>
      {state.unseen ? <Text tone="text.secondary">↓ novas mensagens (pgdown)</Text> : null}
    </Box>
  );
};
