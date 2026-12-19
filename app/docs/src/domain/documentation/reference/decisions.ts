import { err, ok, type Result } from "neverthrow";

export type DecisionFile = Readonly<{ name: string; text: string }>;
export type Decision = Readonly<{ filename: string; slug: string; title: string; body: string }>;
export type InvalidDecision = Readonly<{ kind: "invalid-decision"; file: string; reason: string }>;

const numbered = /^\d{4}-.+\.md$/;
// Both styles in docs/adr: `- Status: accepted` and `- **Status** — accepted`.
const statusLine = /^-\s+(?:\*\*)?status(?:\*\*)?\s*(?::|—)\s*(.+)$/im;
const titleLine = /^#\s+(.+)$/m;
// `[text](0015-name.md#anchor)` between ADR files, with or without a leading `./`.
const decisionLink = /\[([^\]]*)\]\((?:\.\/)?(\d{4}-[^)#\s]+\.md)(#[^)\s]*)?\)/g;

/**
 * Pick the accepted decisions to publish, sorted by file name. Proposed and superseded ones are
 * skipped; a numbered file with no readable status, or an accepted one with no title, fails.
 * "accepted, partially superseded" still counts: the ADR remains in force.
 */
export function selectAcceptedDecisions(
  files: readonly DecisionFile[],
  slugOverrides: Readonly<Record<string, string>>,
): Result<Decision[], InvalidDecision> {
  const decisions: Decision[] = [];
  const routes = new Set<string>();
  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    if (!numbered.test(file.name)) continue;
    const status = statusLine.exec(file.text)?.[1]?.trim().toLowerCase();
    if (!status)
      return err({ kind: "invalid-decision", file: file.name, reason: "no status line" });
    if (!status.startsWith("accepted")) continue;
    const title = titleLine.exec(file.text)?.[1];
    if (!title) return err({ kind: "invalid-decision", file: file.name, reason: "no title" });
    const slug = slugOverrides[file.name] ?? file.name.replace(/\.md$/, "");
    if (routes.has(slug))
      return err({ kind: "invalid-decision", file: file.name, reason: `duplicate route ${slug}` });
    routes.add(slug);
    decisions.push({
      filename: file.name,
      slug,
      title,
      body: file.text.replace(/^#\s+.+\r?\n/, ""),
    });
  }
  // Pages are routes, not files: point links at published siblings, drop the rest to plain text.
  const slugOf = new Map(decisions.map((d) => [d.filename, d.slug]));
  return ok(
    decisions.map((d) => ({
      ...d,
      body: d.body.replace(decisionLink, (_all, text: string, file: string, anchor = "") => {
        const slug = slugOf.get(file);
        return slug ? `[${text}](../${slug}/${anchor})` : text;
      }),
    })),
  );
}
