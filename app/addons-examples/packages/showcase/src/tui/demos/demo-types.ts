/** What the gallery gives every demo (REQ-SHOW-06). */
export interface DemoProps {
  /** The preview has the keyboard: input demos listen only then. */
  readonly focused: boolean;
  /** Animation step in ms; tests shorten it. */
  readonly tickMs?: number;
}
