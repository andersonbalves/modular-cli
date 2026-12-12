import { createElement, useEffect, useState } from "react";
import { Text } from "@modular-cli/tui-components";

// Uses hooks: this only works when the addon and the host share one react instance (design D6).
// It exits after the state update has rendered, so the last frame shows "hooks ok 7".
export const View = ({ onExit }) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(7);
  }, []);
  useEffect(() => {
    if (count === 7) onExit(7);
  }, [count]);
  return createElement(Text, null, `hooks ok ${count}`);
};
