import type { NamespaceViolation } from "./namespace.js";

/** A validation finding. Namespace findings keep their structure so they can map to their own codes. */
export interface Issue {
  readonly text: string;
  readonly namespace?: NamespaceViolation;
}

export const issue = (text: string): Issue => ({ text });

export type Checked<T> = { readonly value: T | undefined; readonly issues: readonly Issue[] };

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";
