import { Text } from "../data-display/data-display.js";
import { Box, measureElement, useInput, type DOMElement } from "ink";
import { useEffect, useReducer, useRef, type ReactNode } from "react";
import { initialScroll, reduceScroll } from "../../domain/scroll/scroll.state.js";

export interface ScrollViewProps {
  /** Whether `pgup`/`pgdown` scroll it. */
  readonly active: boolean;
  /** The content; what does not fit is clipped, and the end shows first. */
  readonly children?: ReactNode;
}

/**
 * A scroll area (REQ-TUI-17/18): fills the space its parent gives it, shows the end of its content
 * and scrolls with `pgup`/`pgdown` while `active`. Content beyond the area is clipped; while
 * scrolled up, growth does not move the visible lines and a line says there is new content below.
 */
export const ScrollView = ({ active, children }: ScrollViewProps) => {
  const area = useRef<DOMElement>(null);
  const content = useRef<DOMElement>(null);
  const [state, dispatch] = useReducer(reduceScroll, initialScroll);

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
      {state.unseen ? <Text tone="text.secondary">↓ conteúdo novo (pgdown)</Text> : null}
    </Box>
  );
};
