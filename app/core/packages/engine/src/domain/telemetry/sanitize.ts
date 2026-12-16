/** Replacement for anything that must not leave the machine (REQ-TEL-03). */
export const REDACTED = "[REDACTED]";
const TRUNCATED = "[TRUNCATED]";
const MAX_DEPTH = 8;
/** Secret values shorter than this are too likely to match ordinary text. */
const MIN_SECRET_LENGTH = 3;

/** What the sanitizer needs from the run; everything else is a pattern. */
export interface SanitizeContext {
  /** Absolute home directory of the user, replaced by `~`. */
  readonly homeDir: string;
  /** Values of the secret config fields of the loaded addons, replaced by exact match. */
  readonly secretValues: readonly string[];
}

const SENSITIVE_KEY = /token|secret|password|passwd|key|authorization|cookie/i;
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g;
const BEARER = /\bBearer\s+[\w.~+/=-]+/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL_QUERY = /(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/g;
const KEY_VALUE =
  /\b([\w.-]*(?:token|secret|password|passwd|key|authorization|cookie)[\w.-]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,;&]+)/gi;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const redactSecretValues = (text: string, secrets: readonly string[]): string =>
  [...secrets]
    .filter((value) => value.length >= MIN_SECRET_LENGTH)
    .sort((a, b) => b.length - a.length)
    .reduce((current, value) => current.split(value).join(REDACTED), text);

const replaceHome = (text: string, homeDir: string): string => {
  const home = homeDir.replace(/[\\/]+$/, "");
  if (home === "") return text;
  return text.replace(new RegExp(`${escapeRegExp(home)}(?![\\w.-])`, "g"), "~");
};

/** Sanitizes one string. Total and idempotent. */
export const sanitizeString = (text: string, context: SanitizeContext): string =>
  replaceHome(
    redactSecretValues(text, context.secretValues)
      .replace(JWT, REDACTED)
      .replace(BEARER, (match) => `${match.slice(0, match.search(/\s/))} ${REDACTED}`)
      .replace(EMAIL, REDACTED)
      .replace(URL_QUERY, "$1")
      .replace(
        KEY_VALUE,
        (_match, key: string, separator: string) => `${key}${separator}${REDACTED}`,
      ),
    context.homeDir,
  );

const sanitizeAt = (value: unknown, context: SanitizeContext, depth: number): unknown => {
  if (value === null || value === undefined) return value;
  switch (typeof value) {
    case "string":
      return sanitizeString(value, context);
    case "number":
    case "boolean":
      return value;
    case "bigint":
      return value.toString();
    case "symbol":
    case "function":
      return REDACTED;
    default:
      break;
  }
  if (depth >= MAX_DEPTH) return TRUNCATED;
  try {
    if (value instanceof Error) {
      return {
        name: sanitizeString(value.name, context),
        message: sanitizeString(value.message, context),
      };
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? REDACTED : value.toISOString();
    }
    if (Array.isArray(value)) return value.map((item) => sanitizeAt(item, context, depth + 1));
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        SENSITIVE_KEY.test(key) ? REDACTED : sanitizeAt(item, context, depth + 1),
      ]),
    );
  } catch {
    return REDACTED;
  }
};

/**
 * Sanitizes any attribute value, log metadata or nested structure: strings are cleaned, values of
 * sensitive keys are replaced whatever their type, errors keep only name and message. Total: never
 * throws, and bounded in depth so cycles cannot loop.
 */
export const sanitizeValue = (value: unknown, context: SanitizeContext): unknown =>
  sanitizeAt(value, context, 0);
