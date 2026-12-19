import { sdkErrors, type CliError } from "@modular-cli/sdk";
import { useInput } from "ink";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { isReservedKey } from "@modular-cli/ui-core";
import {
  chordOf,
  resolveBindings,
  type KeyConflict,
} from "../../domain/keymap/resolve-bindings.js";

export type KeyHandlers = Readonly<Record<string, () => void>>;

export interface KeymapValue {
  readonly addonId: string;
  /** Aborted when the user cancels with `ctrl+c`. */
  readonly signal: AbortSignal;
  /** Registers addon shortcuts; reserved keys are ignored and reported. Returns the unregister function. */
  readonly register: (handlers: { current: KeyHandlers }) => () => void;
  /** A text field is focused: typed characters, `?` included, must reach it instead of opening help. */
  readonly captureText: () => () => void;
  /** Pushes a back handler; the most recent one receives `esc`. Returns the removal function. */
  readonly pushBack: (handler: { current: () => void }) => () => void;
}

const KeymapContext = createContext<KeymapValue | undefined>(undefined);

export interface KeymapProviderProps {
  /** Id of the Addon whose shortcuts are registered; it goes into conflicts. */
  readonly addonId: string;
  /** Called for each addon registration of a reserved key (the engine logs it in development). */
  readonly onConflict?: (conflict: KeyConflict) => void;
  /** Called after `ctrl+c`, once the abort signal has fired, with `CANCELLED/OPERATION_CANCELLED`. */
  readonly onCancel?: (error: CliError) => void;
  /** Called when the user presses the reserved back key (`esc`). */
  readonly onBack?: () => void;
  /** Called when the user presses the reserved help key (`?`). */
  readonly onHelp?: () => void;
  /** The tree whose shortcuts this provider resolves. */
  readonly children?: ReactNode;
}

export const KeymapProvider = ({
  addonId,
  onConflict,
  onCancel,
  onBack,
  onHelp,
  children,
}: KeymapProviderProps) => {
  const controller = useMemo(() => new AbortController(), []);
  const registrations = useRef(new Set<{ current: KeyHandlers }>());
  const textCaptures = useRef(0);
  const backStack = useRef<{ current: () => void }[]>([]);
  const callbacks = useRef({ onConflict, onCancel, onBack, onHelp });
  callbacks.current = { onConflict, onCancel, onBack, onHelp };

  const register = useCallback(
    (handlers: { current: KeyHandlers }) => {
      const { conflicts } = resolveBindings(addonId, Object.keys(handlers.current));
      for (const conflict of conflicts) callbacks.current.onConflict?.(conflict);
      registrations.current.add(handlers);
      return () => {
        registrations.current.delete(handlers);
      };
    },
    [addonId],
  );

  const captureText = useCallback(() => {
    textCaptures.current += 1;
    return () => {
      textCaptures.current -= 1;
    };
  }, []);

  const pushBack = useCallback((handler: { current: () => void }) => {
    backStack.current.push(handler);
    return () => {
      backStack.current = backStack.current.filter((entry) => entry !== handler);
    };
  }, []);

  useInput(
    (input, key) => {
      const chord = chordOf(input, key);
      if (chord === undefined) return;
      if (chord === "?" && textCaptures.current > 0) return;
      if (isReservedKey(chord)) {
        if (chord === "ctrl+c") {
          controller.abort();
          callbacks.current.onCancel?.(sdkErrors.operationCancelled());
        } else if (chord === "esc") {
          const top = backStack.current.at(-1);
          if (top === undefined) callbacks.current.onBack?.();
          else top.current();
        } else callbacks.current.onHelp?.();
        return;
      }
      for (const handlers of registrations.current) {
        if (Object.hasOwn(handlers.current, chord)) handlers.current[chord]?.();
      }
    },
    { isActive: true },
  );

  const value = useMemo<KeymapValue>(
    () => ({ addonId, signal: controller.signal, register, captureText, pushBack }),
    [addonId, controller, register, captureText, pushBack],
  );
  return <KeymapContext.Provider value={value}>{children}</KeymapContext.Provider>;
};

const useKeymapContext = (): KeymapValue => {
  const value = useContext(KeymapContext);
  if (value === undefined) throw new Error("useKeymap hooks must be used inside <KeymapProvider>");
  return value;
};

/**
 * Registers addon shortcuts for the lifetime of the component. `ctrl+c`, `esc` and `?` are reserved:
 * registering them has no effect and is reported through `onConflict`.
 */
export const useKeybindings = (handlers: KeyHandlers): void => {
  const { register } = useKeymapContext();
  const latest = useRef<KeyHandlers>(handlers);
  latest.current = handlers;
  useEffect(() => register(latest), [register]);
};

/** Marks a text field as focused while `active`, so `?` is typed instead of opening help. No-op without a provider. */
export const useTextCapture = (active: boolean): void => {
  const captureText = useContext(KeymapContext)?.captureText;
  useEffect(() => (active ? captureText?.() : undefined), [active, captureText]);
};

/**
 * Handles `esc` while mounted and `active`. The most recently mounted active handler receives it
 * (REQ-TUI-04); without one, `esc` does nothing. No-op without a provider.
 */
export const useBackHandler = (handler: () => void, active = true): void => {
  const pushBack = useContext(KeymapContext)?.pushBack;
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => (active ? pushBack?.(latest) : undefined), [active, pushBack]);
};

export const useKeymapSignal = (): AbortSignal => useKeymapContext().signal;
