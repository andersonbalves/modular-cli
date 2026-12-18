/** Global shortcuts the host owns; an addon can never rebind them (REQ-TUI-04). */
export const RESERVED_KEYS = {
  "ctrl+c": "cancel",
  esc: "back",
  "?": "help",
} as const;

export type ReservedKey = keyof typeof RESERVED_KEYS;
export type ReservedAction = (typeof RESERVED_KEYS)[ReservedKey];

export const isReservedKey = (key: string): key is ReservedKey => Object.hasOwn(RESERVED_KEYS, key);
