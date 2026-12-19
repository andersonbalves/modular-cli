/** Environment variable names an addon may request: `^[A-Z_][A-Z0-9_]*$` (REQ-ADDON-08). */
export const ENV_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;

export const isValidEnvName = (value: unknown): value is string =>
  typeof value === "string" && ENV_NAME_PATTERN.test(value);

/** Executable names an addon may spawn: a bare file name, no path separator (REQ-ADDON-08). */
export const EXECUTABLE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export const isValidExecutableName = (value: unknown): value is string =>
  typeof value === "string" && EXECUTABLE_NAME_PATTERN.test(value);

/** What an addon asks for in its manifest. A request only: the host decides what is granted. */
export interface PermissionDeclaration {
  /**
   * Whether the Addon uses the signed-in session through `context.auth`.
   *
   * @defaultValue `false`
   */
  readonly auth?: boolean;
  /**
   * Names of the environment variables the Addon reads, matching `^[A-Z_][A-Z0-9_]*$`.
   *
   * @defaultValue `[]`
   */
  readonly env?: readonly string[];
  /**
   * Names of the executables the Addon starts through `context.process` (bare file names, no paths).
   *
   * @defaultValue `[]`
   */
  readonly spawn?: readonly string[];
}

/** What the host actually granted (declared ∩ approved by the user). Never declared by the addon. */
export interface GrantedPermissions {
  readonly auth: boolean;
  readonly env: readonly string[];
  readonly spawn: readonly string[];
}

export type TrustTier = "builtin" | "official" | "community";
