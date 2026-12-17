/**
 * Strict decoder of the versioned synthetic fixture (REQ-REPLAY-02). Allowlist only: unknown keys,
 * unknown effects, missing responses and anything that looks like a credential are rejected before
 * the flow runs. A rejection names a path and a reason, never a value.
 */

export const FIXTURE_VERSION = 1;

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface FixtureError {
  readonly category: (typeof CATEGORIES)[number];
  readonly code: string;
}

export interface FixtureEffect {
  readonly effect: EffectName;
  readonly input: Json;
  readonly response: Record<string, Json>;
}

export interface Fixture {
  readonly version: typeof FIXTURE_VERSION;
  readonly request: {
    readonly spec: string;
    readonly registry?: string;
    readonly trust?: boolean;
    readonly grantEnv?: readonly string[];
  };
  /** One instant per clock read, in order. */
  readonly clock: readonly string[];
  /** One generation number per staging, in order. */
  readonly ids: readonly number[];
  /** Expected effects, in order, each with its queued response. */
  readonly effects: readonly FixtureEffect[];
  readonly result: { readonly ok: Json } | { readonly error: FixtureError };
}

export type RejectionReason =
  | "unsupported-version"
  | "missing-field"
  | "unknown-field"
  | "invalid-value"
  | "credential";

export interface FixtureRejection {
  readonly kind: "invalid";
  readonly path: string;
  readonly reason: RejectionReason;
}

export type Decoded = { readonly kind: "fixture"; readonly fixture: Fixture } | FixtureRejection;

const CATEGORIES = ["AUTH", "CONFLICT", "INTERNAL", "NETWORK", "NOT_FOUND", "VALIDATION"] as const;

/** `error` is the only alternative to a success response, for the effects that can fail. */
type Check = (value: unknown, path: string) => void;

class Rejected extends Error {
  readonly path: string;
  readonly reason: RejectionReason;
  constructor(path: string, reason: RejectionReason) {
    super(reason);
    this.path = path;
    this.reason = reason;
  }
}

const fail = (path: string, reason: RejectionReason = "invalid-value"): never => {
  throw new Rejected(path, reason);
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const string: Check = (value, path) => void (typeof value === "string" || fail(path));
const boolean: Check = (value, path) => void (typeof value === "boolean" || fail(path));
const integer: Check = (value, path) =>
  void ((typeof value === "number" && Number.isSafeInteger(value) && value >= 0) || fail(path));
const instant: Check = (value, path) =>
  void (
    (typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) ||
    fail(path)
  );
const json: Check = () => undefined;
const nullable =
  (check: Check): Check =>
  (value, path) =>
    value === null ? undefined : check(value, path);
const arrayOf =
  (check: Check): Check =>
  (value, path) =>
    Array.isArray(value) ? value.forEach((item, i) => check(item, `${path}[${i}]`)) : fail(path);

const object =
  (required: Record<string, Check>, optional: Record<string, Check> = {}): Check =>
  (value, path) => {
    if (!isObject(value)) return fail(path === "" ? "$" : path);
    const at = (key: string) => (path === "" ? key : `${path}.${key}`);
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(required, key) && !Object.hasOwn(optional, key)) {
        fail(path === "" ? "$" : path, "unknown-field");
      }
    }
    for (const [key, check] of Object.entries(required)) {
      if (!Object.hasOwn(value, key)) fail(at(key), "missing-field");
      check(value[key], at(key));
    }
    for (const [key, check] of Object.entries(optional)) {
      if (Object.hasOwn(value, key)) check(value[key], at(key));
    }
  };

const errorShape = object({
  category: (value, path) => void (CATEGORIES.includes(value as never) || fail(path)),
  code: (value, path) =>
    void ((typeof value === "string" && /^[A-Z_]{1,60}$/.test(value)) || fail(path)),
});

/** A success response, or `{ error }` for effects that report typed failures. */
const orError =
  (success: Check): Check =>
  (value, path) =>
    isObject(value) && Object.hasOwn(value, "error")
      ? object({ error: errorShape })(value, path)
      : success(value, path);

const nothing = object({});

const manifest = object(
  {
    id: string,
    apiVersion: integer,
    description: string,
    commands: arrayOf(
      object({
        path: arrayOf(string),
        summary: string,
        args: arrayOf(json),
        options: arrayOf(json),
      }),
    ),
    permissions: object({}, { auth: boolean, env: arrayOf(string) }),
    configFields: arrayOf(
      object(
        { key: string, description: string, type: string },
        { required: boolean, secret: boolean },
      ),
    ),
  },
  { commandPrefix: string },
);

const packageNames = arrayOf(string);

/** Every effect the installation may request, with the exact shape of its input and response. */
const EFFECTS = {
  "lock.acquire": [object({ command: string }), orError(nothing)],
  "lock.release": [nothing, nothing],
  "journal.recover": [nothing, orError(nothing)],
  "journal.commit": [json, nothing],
  "generation.stage": [nothing, object({ previous: nullable(integer) })],
  "generation.discard": [object({ generation: integer }), nothing],
  "generation.collect": [object({ current: integer, previous: nullable(integer) }), nothing],
  "home.readText": [object({ path: string }), object({ json })],
  "npm.view": [object({ name: string, selector: string }), orError(object({ document: json }))],
  "npm.install": [object({ generation: integer, specs: arrayOf(string) }), orError(nothing)],
  "npm.rebuild": [object({ generation: integer, packages: packageNames }), orError(nothing)],
  "inspector.inspect": [object({ packageName: string }), orError(object({ manifest }))],
} satisfies Record<string, readonly [Check, Check]>;

export type EffectName = keyof typeof EFFECTS;

const effect: Check = (value, path) => {
  object({ effect: string, input: json, response: json })(value, path);
  const { effect: name, input, response } = value as Record<string, unknown>;
  if (!Object.hasOwn(EFFECTS, name as string)) fail(`${path}.effect`);
  const [checkInput, checkResponse] = EFFECTS[name as EffectName];
  checkInput(input, `${path}.input`);
  checkResponse(response, `${path}.response`);
};

const fixtureShape = object({
  version: json,
  request: object(
    { spec: string },
    { registry: string, trust: boolean, grantEnv: arrayOf(string) },
  ),
  clock: arrayOf(instant),
  ids: arrayOf(integer),
  effects: arrayOf(effect),
  result: (value, path) =>
    isObject(value) && Object.hasOwn(value, "ok")
      ? object({ ok: json })(value, path)
      : object({ error: errorShape })(value, path),
});

const SECRET_VALUE =
  /bearer\s+\S|_authToken|_password|\bnpm_[A-Za-z0-9]{8,}|\bgh[pousr]_[A-Za-z0-9]{8,}|-----BEGIN|:\/\/[^/\s]*:[^/\s]*@|\beyJ[A-Za-z0-9_-]{10,}\./i;
const SECRET_KEY = /^(environment|.*token|password|secrets|authorization|api_?key)$/i;
const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;

/**
 * `env` is allowed only as a list of variable names (a permission), never as a map of values, and
 * `secret` only as the boolean flag of a config field.
 */
const credentialFree = (value: unknown, path: string): void => {
  if (typeof value === "string") {
    if (SECRET_VALUE.test(value)) fail(path, "credential");
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => credentialFree(item, `${path}[${i}]`));
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const leaks =
        SECRET_KEY.test(key) ||
        SECRET_VALUE.test(key) ||
        (key === "env" &&
          !(Array.isArray(item) && item.every((n) => typeof n === "string" && ENV_NAME.test(n)))) ||
        (key === "secret" && typeof item !== "boolean");
      // The key is data, so it is not part of the reported path.
      if (leaks) fail(path, "credential");
      credentialFree(item, `${path}.${/^[A-Za-z_]\w{0,39}$/.test(key) ? key : "[key]"}`);
    }
  }
};

export const decodeFixture = (raw: unknown): Decoded => {
  try {
    credentialFree(raw, "$");
    if (isObject(raw) && Object.hasOwn(raw, "version") && raw["version"] !== FIXTURE_VERSION) {
      fail("version", "unsupported-version");
    }
    fixtureShape(raw, "");
    return { kind: "fixture", fixture: raw as unknown as Fixture };
  } catch (cause) {
    if (cause instanceof Rejected) {
      return { kind: "invalid", path: cause.path, reason: cause.reason };
    }
    // Only a structure too deep to walk ends here.
    return { kind: "invalid", path: "$", reason: "invalid-value" };
  }
};
