import type { CliErrorCategory } from "./categories.js";

/** Stable, machine-readable identifier: UPPER_SNAKE_CASE (REQ-ERR-03). */
export type ErrorCode = Uppercase<string>;

export type ErrorDetails = Readonly<Record<string, string | number | boolean>>;

/** The single failure shape shared by addons, modules and the host (REQ-ERR-01). Plain frozen data, no class. */
export interface CliError {
  readonly _tag: "CliError";
  readonly category: CliErrorCategory;
  readonly code: ErrorCode;
  readonly message: string;
  readonly hint?: string;
  readonly recoverable: boolean;
  readonly details?: ErrorDetails;
  readonly cause?: unknown;
}

export interface CliErrorOptions {
  readonly hint?: string | undefined;
  readonly recoverable?: boolean | undefined;
  readonly details?: ErrorDetails | undefined;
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
