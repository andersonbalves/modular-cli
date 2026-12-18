/** Pure state of the gallery (REQ-SHOW-04, REQ-SHOW-05, REQ-SHOW-06). No React, no I/O. */

export const WIDTH_PRESETS = [40, 60, 80, 120, "auto"] as const;
export type WidthPreset = (typeof WIDTH_PRESETS)[number];

export type GalleryFocus = "list" | "preview";
export type GalleryTheme = "dark" | "light";

export interface GalleryState {
  readonly count: number;
  readonly selected: number;
  readonly focus: GalleryFocus;
  readonly theme: GalleryTheme;
  readonly colorEnabled: boolean;
  readonly width: WidthPreset;
  readonly helpOpen: boolean;
}

/** A key as the gallery understands it; the view maps Ink's key object to this. */
export type GalleryKey =
  | { readonly name: "up" }
  | { readonly name: "down" }
  | { readonly name: "enter" }
  | { readonly name: "esc" }
  | { readonly name: "char"; readonly char: string };

export type GalleryEffect =
  | { readonly type: "none" }
  /** The key belongs to the focused preview. */
  | { readonly type: "forward" }
  | { readonly type: "exit"; readonly code: number };

export interface GalleryStep {
  readonly state: GalleryState;
  readonly effect: GalleryEffect;
}

export const initialGalleryState = (count: number): GalleryState => ({
  count,
  selected: 0,
  focus: "list",
  theme: "dark",
  colorEnabled: true,
  width: "auto",
  helpOpen: false,
});

const NONE: GalleryEffect = { type: "none" };
const stay = (state: GalleryState): GalleryStep => ({ state, effect: NONE });
const to = (state: GalleryState, change: Partial<GalleryState>): GalleryStep =>
  stay({ ...state, ...change });

const move = (state: GalleryState, delta: number): GalleryStep =>
  to(state, { selected: Math.min(state.count - 1, Math.max(0, state.selected + delta)) });

const nextWidth = (width: WidthPreset): WidthPreset =>
  WIDTH_PRESETS[(WIDTH_PRESETS.indexOf(width) + 1) % WIDTH_PRESETS.length] ?? "auto";

const onList = (state: GalleryState, key: GalleryKey): GalleryStep => {
  if (key.name === "up") return move(state, -1);
  if (key.name === "down") return move(state, 1);
  if (key.name === "enter") return to(state, { focus: "preview" });
  if (key.name === "esc") return { state, effect: { type: "exit", code: 0 } };
  switch (key.char) {
    case "k":
      return move(state, -1);
    case "j":
      return move(state, 1);
    case "t":
      return to(state, { theme: state.theme === "dark" ? "light" : "dark" });
    case "c":
      return to(state, { colorEnabled: !state.colorEnabled });
    case "w":
      return to(state, { width: nextWidth(state.width) });
    default:
      return stay(state);
  }
};

const onPreview = (state: GalleryState, key: GalleryKey): GalleryStep =>
  key.name === "esc" ? to(state, { focus: "list" }) : { state, effect: { type: "forward" } };

export const reduceGallery = (state: GalleryState, key: GalleryKey): GalleryStep => {
  if (state.helpOpen) return to(state, { helpOpen: false });
  if (key.name === "char" && key.char === "?") return to(state, { helpOpen: true });
  return state.focus === "list" ? onList(state, key) : onPreview(state, key);
};
