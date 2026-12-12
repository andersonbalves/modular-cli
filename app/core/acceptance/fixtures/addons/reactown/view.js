import { createElement, useEffect, useState } from "react";
import { Text } from "@modular-cli/tui-components";

// Uses hooks: this only works when the addon and the host share one react instance (design D6).
export const View = ({ onExit }) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(7);
    onExit(7);
  }, []);
  return createElement(Text, null, `hooks ok ${count}`);
};
