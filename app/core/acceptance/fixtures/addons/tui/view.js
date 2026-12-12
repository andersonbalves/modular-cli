import { createElement, useEffect, useState } from "react";
import { Text } from "@modular-cli/tui-components";

export const View = ({ onExit }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    onExit(5);
  }, []);
  return createElement(Text, null, ready ? "interface pronta" : "carregando");
};
