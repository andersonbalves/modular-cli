/** Accepted `@` mentions and how a wrapper sends them (REQ-AGENT-10). */

/** A mention the user accepted from the list. `label` is how it appears in the text, `@` included. */
export interface MentionSpan<T = unknown> {
  readonly label: string;
  /** What the wrapper's provider returned for it. */
  readonly item: T;
}

/** How a wrapper sends one mention: rewritten text, or a resource link next to the text. */
export type MentionEncoding =
  | { readonly kind: "text"; readonly replacement: string }
  | { readonly kind: "link"; readonly uri: string; readonly name: string };

export type MentionEncoder<T> = (span: MentionSpan<T>) => MentionEncoding;

export interface ResourceLink {
  readonly uri: string;
  readonly name: string;
}

export interface EncodedPrompt {
  /** The text to send, with rewritten mentions. */
  readonly text: string;
  readonly links: readonly ResourceLink[];
}

/** A label still stands when it appears in the text and is not the start of a longer word. */
const findIntact = (text: string, label: string, from: number): number => {
  for (let at = text.indexOf(label, from); at >= 0; at = text.indexOf(label, at + 1)) {
    const next = text[at + label.length];
    if (next === undefined || /\s/.test(next)) return at;
  }
  return -1;
};

/**
 * Applies the accepted mentions to the submitted text. A mention whose label was edited (it no longer
 * appears whole) is dropped and the text is sent as typed.
 */
export const encodeMentions = <T>(
  text: string,
  spans: readonly MentionSpan<T>[],
  encode: MentionEncoder<T>,
): EncodedPrompt => {
  let result = text;
  let cursor = 0;
  const links: ResourceLink[] = [];
  for (const span of spans) {
    const at = findIntact(result, span.label, cursor);
    if (at < 0) continue;
    const encoding = encode(span);
    if (encoding.kind === "text") {
      result = result.slice(0, at) + encoding.replacement + result.slice(at + span.label.length);
      cursor = at + encoding.replacement.length;
    } else {
      links.push({ uri: encoding.uri, name: encoding.name });
      cursor = at + span.label.length;
    }
  }
  return { text: result, links };
};

/** ACP prompt content blocks for an encoded prompt: the text, then one resource link per link. */
export const promptBlocks = (
  prompt: EncodedPrompt,
): readonly (
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "resource_link"; readonly uri: string; readonly name: string }
)[] => [
  { type: "text", text: prompt.text },
  ...prompt.links.map((link) => ({
    type: "resource_link" as const,
    uri: link.uri,
    name: link.name,
  })),
];
