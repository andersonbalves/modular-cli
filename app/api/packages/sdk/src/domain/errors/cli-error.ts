import type { CliErrorCategory } from "./categories.js";

/** Stable, machine-readable identifier: UPPER_SNAKE_CASE (REQ-ERR-03). */
export type ErrorCode = Uppercase<string>;

/** Facts about the failure; only strings, numbers and booleans, so they survive `--json`. */
export type ErrorDetails = Readonly<Record<string, string | number | boolean>>;

/** The single failure shape shared by addons, modules and the host (REQ-ERR-01). Plain frozen data, no class. */
export interface CliError {
  /** Marks the value as a `CliError`; use `isCliError` to test it. */
  readonly _tag: "CliError";
  /** Decides the exit code. */
  readonly category: CliErrorCategory;
  /** Stable identifier consumers may match on. */
  readonly code: ErrorCode;
  /** What went wrong, for people. Never match on it. */
  readonly message: string;
  /** What to try next. */
  readonly hint?: string;
  /** Whether trying again may work; always `false` for `INTERNAL`. */
  readonly recoverable: boolean;
  /** Extra facts, written to `--json`. */
  readonly details?: ErrorDetails;
  /** The original failure; never written to `--json`. */
  readonly cause?: unknown;
}

/** Optional parts of a `CliError`. */
export interface CliErrorOptions {
  /** What to try next. */
  readonly hint?: string | undefined;
  /**
   * Whether trying again may work; ignored for `INTERNAL`.
   *
   * @defaultValue `true`
   */
  readonly recoverable?: boolean | undefined;
  /** Extra facts, written to `--json`. */
  readonly details?: ErrorDetails | undefined;
  /** The original failure, kept for diagnosis and never written to `--json`. */
  readonly cause?: unknown;
}

const CODE_PATTERN = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** Runtime counterpart of the `ErrorCode` type: the full pattern of REQ-ERR-03. */
export const isValidErrorCode = (code: unknown): code is ErrorCode =>
  typeof code === "string" && CODE_PATTERN.test(code);

const make = (
  category: CliErrorCategory,
  code: ErrorCode,
  message: string,
  options: CliErrorOptions = {},
): CliError => {
  // `INTERNAL` is never recoverable, whatever the caller asks (REQ-ERR-04).
  const recoverable = category === "INTERNAL" ? false : (options.recoverable ?? true);
  return Object.freeze({
    _tag: "CliError" as const,
    category,
    code,
    message,
    recoverable,
    ...(options.hint === undefined ? {} : { hint: options.hint }),
    ...(options.details === undefined ? {} : { details: Object.freeze({ ...options.details }) }),
    ...("cause" in options && options.cause !== undefined ? { cause: options.cause } : {}),
  });
};

const forCategory =
  (category: CliErrorCategory) =>
  (code: ErrorCode, message: string, options?: CliErrorOptions): CliError =>
    make(category, code, message, options);

/** Factories, one per category. */
export const cliError = {
  internal: forCategory("INTERNAL"),
  validation: forCategory("VALIDATION"),
  auth: forCategory("AUTH"),
  notFound: forCategory("NOT_FOUND"),
  conflict: forCategory("CONFLICT"),
  network: forCategory("NETWORK"),
  cancelled: (
    message = "Operação cancelada pelo usuário.",
    options?: CliErrorOptions,
    code: ErrorCode = "OPERATION_CANCELLED",
  ): CliError => make("CANCELLED", code, message, options),
} as const;

/** Recognizes a `CliError` by its tag, so it works across duplicated copies of the SDK (no `instanceof`). */
export const isCliError = (value: unknown): value is CliError =>
  typeof value === "object" &&
  value !== null &&
  (value as { _tag?: unknown })._tag === "CliError" &&
  typeof (value as { category?: unknown }).category === "string" &&
  typeof (value as { code?: unknown }).code === "string";
