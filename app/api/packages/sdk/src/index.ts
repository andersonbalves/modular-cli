// Public entry of @modular-cli/sdk: pure domain contract only (REQ-TKIT-01).
export {
  ERROR_CATEGORIES,
  EXIT_CODES,
  EXIT_SUCCESS,
  type CliErrorCategory,
} from "./domain/errors/categories.js";
export {
  cliError,
  isCliError,
  isValidErrorCode,
  type CliError,
  type CliErrorOptions,
  type ErrorCode,
  type ErrorDetails,
} from "./domain/errors/cli-error.js";
export { exitCodeOf, exitCodeOfCategory } from "./domain/errors/exit-codes.js";
export {
  ERROR_CATALOG,
  SDK_ERROR_CODES,
  sdkErrors,
  type ErrorCatalogEntry,
  type SdkErrorCode,
} from "./domain/errors/error-codes.js";
export { decode, decodeSync, formatIssue } from "./domain/decoding/decode.js";
export {
  ENVELOPE_SCHEMA_VERSION,
  exitCodeOfOutcome,
  toEnvelope,
  type Envelope,
  type FailureEnvelope,
  type SuccessEnvelope,
} from "./domain/errors/envelope.js";
export type { HeadlessOutput, JsonValue } from "./domain/execution/headless-output.js";
export { decodeBlocks } from "./domain/presentation/decode-blocks.js";
export {
  BLOCK_KINDS,
  MAX_SECTION_DEPTH,
  STATUS_BLOCK_LEVELS,
  TEXT_TONES,
  type Block,
  type BlockKind,
  type KeyValueEntry,
  type StatusBlockLevel,
  type TableBlockColumn,
  type TableCell,
  type TextTone,
  type TreeBlockNode,
} from "./domain/presentation/block.js";
export {
  P,
  Result,
  ResultAsync,
  err,
  errAsync,
  fromPromise,
  fromThrowable,
  match,
  ok,
  okAsync,
  safeTry,
} from "./domain/fp/index.js";

// Addon contract
export {
  API_VERSION,
  SUPPORTED_API_VERSIONS,
  isSupportedApiVersion,
  type ApiVersion,
} from "./domain/manifest/api-version.js";
export {
  defineCommand,
  type CommandArg,
  type CommandDefinition,
  type CommandOption,
  type CommandOptionType,
  type HeadlessModule,
  type TuiModule,
  type TuiView,
  type TuiViewProps,
} from "./domain/manifest/command-definition.js";
export { defineAddon, type AddonManifest, type ConfigField } from "./domain/manifest/manifest.js";
export {
  ADDON_ID_MAX_LENGTH,
  isValidAddonId,
  validateManifest,
} from "./domain/manifest/validate-manifest.js";
export {
  GOVERNED_GROUPS,
  RESERVED_ROOTS,
  isGovernedGroup,
  isReservedRoot,
} from "./domain/manifest/namespace.js";
export {
  ENV_NAME_PATTERN,
  isValidEnvName,
  EXECUTABLE_NAME_PATTERN,
  isValidExecutableName,
  type GrantedPermissions,
  type PermissionDeclaration,
  type TrustTier,
} from "./domain/manifest/permissions.js";
export type {
  CommandInput,
  ExecutionEnv,
  ExecutionMode,
} from "./domain/execution/execution-env.js";
export {
  canOpenTui,
  resolveExecutionMode,
  tuiWhenFlag,
  tuiWhenInteractive,
  tuiWhenMissingArgs,
  type ModeResolver,
} from "./domain/execution/resolve-mode.js";

// Ports
export type { AddonContext } from "./domain/ports/addon-context.js";
export type { HeadlessContext } from "./domain/ports/headless-context.js";
export type {
  ProgressHandle,
  ProgressOptions,
  SpinnerHandle,
  UiPort,
} from "./domain/ports/ui-port.js";
export type { AuthPort, AuthSession, SessionRequirement } from "./domain/ports/auth-port.js";
export type {
  ProcessExit,
  ProcessHandle,
  ProcessPort,
  SpawnOptions,
} from "./domain/ports/process-port.js";
export type { ConfigPort, PublicCliSettings } from "./domain/ports/config-port.js";
export type { LogMetadata, LoggerPort } from "./domain/ports/logger-port.js";
export type {
  SpanHandle,
  TelemetryAttributes,
  TelemetryPort,
  TelemetryValue,
} from "./domain/ports/telemetry-port.js";
