import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addProfileBlock, removeProfileBlock } from "./profile-block.js";

describe("REQ-INSTL-04/05 profile blocks", () => {
  it.each(["bash", "zsh", "fish"] as const)("is idempotent and reversible for %s", (shell) => {
    fc.assert(
      fc.property(
        fc.string().filter((text) => !text.includes("# >>> modular-cli >>>")),
        (text) => {
          const updated = addProfileBlock(text, shell, "/home/user name/.modular-cli/bin");
          expect(addProfileBlock(updated, shell, "/home/user name/.modular-cli/bin")).toBe(updated);
          expect(removeProfileBlock(updated)).toBe(text);
        },
      ),
    );
  });
});
