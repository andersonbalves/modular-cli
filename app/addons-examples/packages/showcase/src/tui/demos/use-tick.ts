import { useEffect, useState } from "react";

// The package carries no Node types; these are the only timers the demos need.
declare const setInterval: (callback: () => void, ms: number) => unknown;
declare const clearInterval: (handle: unknown) => void;

/** A counter that goes up every `ms` milliseconds while the component is mounted. */
export const useTick = (ms: number): number => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return tick;
};
