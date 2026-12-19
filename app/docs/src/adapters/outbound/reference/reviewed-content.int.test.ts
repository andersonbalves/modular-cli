import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CaptureWorkspace } from "../capture/prepare.ts";
import { generateReviewedContent, reviewedDiagrams } from "./reviewed-content.ts";

let snapshot: string;
const put = async (path: string, text: string) => {
  await mkdir(dirname(join(snapshot, path)), { recursive: true });
  await writeFile(join(snapshot, path), text);
};
const adr = (status: string, title: string) => `# ${title}\n\n- Status: ${status}\n\nBody.\n`;
const workspace = () => ({ snapshot }) as unknown as CaptureWorkspace;
const decisionPages = () =>
  readdir(join(snapshot, "app/docs/content/docs/arquitetura/gerado/decisoes"));

beforeEach(async () => {
  snapshot = await mkdtemp(join(tmpdir(), "reviewed-content-"));
  await put("GLOSSARY.md", "# Glossary\n\nTerm.\n");
  await put("docs/adr/0001-first.md", adr("accepted", "First"));
  await put("docs/adr/0002-second.md", adr("proposed", "Second"));
  await put("docs/adr/README.md", "# Index\n");
  for (const diagram of reviewedDiagrams) await put(diagram.path, "flowchart TD\n  A --> B\n");
});
afterEach(() => rm(snapshot, { recursive: true, force: true }));

describe("generateReviewedContent", () => {
  it("publishes accepted ADRs found by scanning and omits the others", async () => {
    await generateReviewedContent(workspace());
    const pages = await decisionPages();
    expect(pages).toContain("0001-first.md");
    expect(pages).not.toContain("0002-second.md");
    const meta = JSON.parse(
      await readFile(
        join(snapshot, "app/docs/content/docs/arquitetura/gerado/decisoes/meta.json"),
        "utf8",
      ),
    );
    expect(meta.pages).toEqual(["0001-first"]);
  });

  it("writes one page per named diagram", async () => {
    await generateReviewedContent(workspace());
    const files = await readdir(join(snapshot, "app/docs/content/docs/arquitetura/gerado"));
    for (const diagram of reviewedDiagrams) expect(files).toContain(`${diagram.id}.mdx`);
  });

  it("fails naming the path when a named diagram source is missing", async () => {
    const missing = reviewedDiagrams[0]!;
    await rm(join(snapshot, missing.path));
    await expect(generateReviewedContent(workspace())).rejects.toThrow(
      `reviewed content: missing source ${missing.path}`,
    );
  });

  it("fails naming the file when an accepted ADR has no status line", async () => {
    await put("docs/adr/0003-broken.md", "# Broken\n\nNo status.\n");
    await expect(generateReviewedContent(workspace())).rejects.toThrow(
      "reviewed content: ADR 0003-broken.md: no status line",
    );
  });
});
