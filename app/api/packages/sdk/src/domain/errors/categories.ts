/** The seven error categories and the process exit code of each (REQ-ERR-02). */
export const EXIT_CODES = {
  INTERNAL: 1,
  VALIDATION: 2,
  AUTH: 3,
  NOT_FOUND: 4,
  CONFLICT: 5,
  NETWORK: 6,
  CANCELLED: 130,
} as const;

export type CliErrorCategory = keyof typeof EXIT_CODES;

export const ERROR_CATEGORIES = Object.keys(EXIT_CODES) as readonly CliErrorCategory[];

/** Exit code of a successful command. */
export const EXIT_SUCCESS = 0;
