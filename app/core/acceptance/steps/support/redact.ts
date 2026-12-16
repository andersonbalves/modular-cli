const HIDDEN = "[redigido]";
const EXCERPT_LIMIT = 2000;
const SENSITIVE_NAME = /token|secret|passw|credential|api[-_]?key|authorization|_auth/i;

const SENSITIVE_KEY = "(?:token|secret|password|passwd|credential|api[-_]?key|authorization|_auth)";
/** An authorization scheme is followed by the credential, so both are hidden together. */
const SCHEME = "(?:(?:basic|bearer|token|digest)[ \\t]+)?";

const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${HIDDEN}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, HIDDEN],
  [/(\/\/[^\s/:@]+):[^\s/@]+@/g, `$1:${HIDDEN}@`],
  // `name=value`, `name: value` and `"name": "value"`.
  [
    new RegExp(`(${SENSITIVE_KEY}\\w*["']?\\s*[:=]\\s*["']?)${SCHEME}[^\\s"',}]+`, "gi"),
    `$1${HIDDEN}`,
  ],
  // `--name value`: only flags, so that prose mentioning a token stays readable.
  [new RegExp(`(--[\\w-]*${SENSITIVE_KEY}[\\w-]*[ \\t]+["']?)[^\\s"',}]+`, "gi"), `$1${HIDDEN}`],
];

/** Values the launch itself marks as sensitive, by environment variable name or argument flag. */
export const secretsOf = (
  args: readonly string[],
  env: Readonly<Record<string, string>>,
): string[] => {
  const fromEnv = Object.entries(env)
    .filter(([name]) => SENSITIVE_NAME.test(name))
    .map(([, value]) => value);
  const fromArgs = args.flatMap((arg, index) => {
    const [name = "", ...rest] = arg.split("=");
    if (!SENSITIVE_NAME.test(name)) return [];
    if (rest.length > 0) return [rest.join("=")];
    return name.startsWith("-") ? [args[index + 1] ?? ""] : [];
  });
  return [...fromEnv, ...fromArgs].filter((value) => value.length >= 4);
};

/** The redacted tail of an output. Redacting before cutting never leaves half a secret behind. */
export const excerpt = (text: string, secrets: readonly string[]): string => {
  const known = [...secrets]
    .sort((left, right) => right.length - left.length)
    .reduce((current, secret) => current.replaceAll(secret, HIDDEN), text);
  const redacted = PATTERNS.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    known,
  );
  return redacted === "" ? "(vazio)" : redacted.slice(-EXCERPT_LIMIT);
};
