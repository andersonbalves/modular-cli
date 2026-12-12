import { createElement, useEffect, useState } from "react";
import { Text } from "@modular-cli/tui-components";

export const View = ({ onExit }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) onExit(5);
  }, [ready]);
  return createElement(Text, null, ready ? "interface pronta" : "carregando");
};
