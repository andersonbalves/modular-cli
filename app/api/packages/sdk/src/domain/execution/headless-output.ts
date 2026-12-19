import type { Block } from "../presentation/block.js";

/** Any value that survives a round trip through JSON. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * What a successful headless handler returns (REQ-ADDON-05). `data` is the machine contract and the
 * only part `--json` writes; `blocks` are presentation for human output and never enter the envelope
 * (REQ-PRES-02).
 */
export interface HeadlessOutput {
  /** The machine contract: written as `data` by `--json`. */
  readonly data: JsonValue;
  /** Presentation for people; ignored by `--json`. */
  readonly blocks?: readonly Block[];
}
