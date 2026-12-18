import { renderBlocks as renderHostBlocks } from "@modular-cli/ui-core";
import type { Block } from "../domain/presentation/block.js";

export interface RenderBlocksOptions {
  /** Terminal width in columns. Default 80, as the host. */
  readonly width?: number;
}

/**
 * Blocks as the plain text the host writes to stdout at `width`: same theme-independent layout,
 * sanitization and wrapping, no color (REQ-TKIT-10). Lets a test assert or snapshot human output
 * without the engine.
 */
export const renderBlocks = (blocks: readonly Block[], options: RenderBlocksOptions = {}): string =>
  renderHostBlocks(blocks, options.width === undefined ? {} : { width: options.width });
