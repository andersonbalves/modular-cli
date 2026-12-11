/** Version of the addon contract this SDK implements (REQ-ADDON-03). */
export const API_VERSION = 1;

export type ApiVersion = typeof API_VERSION;

export const SUPPORTED_API_VERSIONS: readonly number[] = [API_VERSION];

export const isSupportedApiVersion = (value: unknown): value is ApiVersion =>
  typeof value === "number" && SUPPORTED_API_VERSIONS.includes(value);
