/** Pure exit rule of `showcase demo` (REQ-SHOW-10). No React, no I/O. */

/** A key as the demo view understands it; the view maps Ink's key object to this. */
export type DemoKey =
  | { readonly name: "esc" }
  | { readonly name: "char"; readonly char: string }
  | { readonly name: "other" };

/** Demos that type characters: `q` is text there, so only `esc` leaves. */
const TYPING_DEMOS: ReadonlySet<string> = new Set(["TextInput", "PromptInput"]);

/** Whether the key ends the demo of `component`: `esc` always, `q` unless the demo types text. */
export const demoExitKey = (component: string, key: DemoKey): boolean =>
  key.name === "esc" || (key.name === "char" && key.char === "q" && !TYPING_DEMOS.has(component));
