import type { Block } from "../presentation/block.js";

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
  readonly data: JsonValue;
  readonly blocks?: readonly Block[];
}
