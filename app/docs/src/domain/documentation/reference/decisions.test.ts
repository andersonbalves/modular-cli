import { describe, expect, it } from "vitest";
import { selectAcceptedDecisions } from "./decisions";

const adr = (status: string, title = "Some decision") =>
  `# ${title}\n\n- ${status}\n- Date: 2026-12-18\n\n## Context\n\nBody text.\n`;

describe("selectAcceptedDecisions", () => {
  it("publishes an accepted ADR absent from the old fixed list", () => {
    const result = selectAcceptedDecisions(
      [{ name: "0013-read-only-diagnostics.md", text: adr("Status: accepted", "Diagnostics") }],
      {},
    );
    expect(result._unsafeUnwrap()).toEqual([
      {
        filename: "0013-read-only-diagnostics.md",
        slug: "0013-read-only-diagnostics",
        title: "Diagnostics",
        body: "\n- Status: accepted\n- Date: 2026-12-18\n\n## Context\n\nBody text.\n",
      },
    ]);
  });

  it("accepts both status line styles and a trailing qualifier", () => {
    const result = selectAcceptedDecisions(
      [
        { name: "0010-a.md", text: adr("**Status** — accepted") },
        { name: "0011-b.md", text: adr("Status: accepted (amended 2026-12-17)") },
        { name: "0012-c.md", text: adr("Status: accepted, partially superseded by 0015") },
      ],
      {},
    );
    expect(result._unsafeUnwrap().map((d) => d.filename)).toEqual([
      "0010-a.md",
      "0011-b.md",
      "0012-c.md",
    ]);
  });

  it("skips proposed and superseded ADRs without failing", () => {
    const result = selectAcceptedDecisions(
      [
        { name: "0020-x.md", text: adr("**Status** — proposed") },
        { name: "0021-y.md", text: adr("Status: superseded by 0022") },
      ],
      {},
    );
    expect(result._unsafeUnwrap()).toEqual([]);
  });

  it("ignores files that are not numbered decisions", () => {
    const result = selectAcceptedDecisions([{ name: "README.md", text: "# Index\n" }], {});
    expect(result._unsafeUnwrap()).toEqual([]);
  });

  it("keeps a published slug through an override", () => {
    const result = selectAcceptedDecisions(
      [{ name: "0018-static.md", text: adr("**Status** — accepted") }],
      { "0018-static.md": "0013-static" },
    );
    expect(result._unsafeUnwrap()[0]?.slug).toBe("0013-static");
  });

  it("fails naming the file when the status line is missing", () => {
    const result = selectAcceptedDecisions(
      [{ name: "0030-z.md", text: "# Title\n\nNo status here.\n" }],
      {},
    );
    expect(result._unsafeUnwrapErr()).toEqual({
      kind: "invalid-decision",
      file: "0030-z.md",
      reason: "no status line",
    });
  });

  it("fails naming the file when an accepted ADR has no title", () => {
    const result = selectAcceptedDecisions(
      [{ name: "0031-w.md", text: "- Status: accepted\n\nBody.\n" }],
      {},
    );
    expect(result._unsafeUnwrapErr()).toMatchObject({ file: "0031-w.md", reason: "no title" });
  });

  it("fails when two decisions would share a route", () => {
    const result = selectAcceptedDecisions(
      [
        { name: "0040-a.md", text: adr("Status: accepted") },
        { name: "0041-b.md", text: adr("Status: accepted") },
      ],
      { "0041-b.md": "0040-a" },
    );
    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: "invalid-decision",
      reason: "duplicate route 0040-a",
    });
  });

  describe("links between decisions", () => {
    const withLink = (status: string, link: string) =>
      `# T\n\n- ${status}\n- See ${link} for more.\n`;

    it("points a link to another published ADR at its route", () => {
      const result = selectAcceptedDecisions(
        [
          { name: "0012-a.md", text: withLink("Status: accepted", "[0015](0015-b.md#why)") },
          { name: "0015-b.md", text: adr("Status: accepted") },
        ],
        {},
      );
      expect(result._unsafeUnwrap()[0]?.body).toContain("[0015](../0015-b/#why)");
    });

    it("follows a slug override when linking", () => {
      const result = selectAcceptedDecisions(
        [
          { name: "0001-a.md", text: withLink("Status: accepted", "[18](./0018-x.md)") },
          { name: "0018-x.md", text: adr("Status: accepted") },
        ],
        { "0018-x.md": "0013-x" },
      );
      expect(result._unsafeUnwrap()[0]?.body).toContain("[18](../0013-x/)");
    });

    it("keeps only the text of a link to an unpublished ADR", () => {
      const result = selectAcceptedDecisions(
        [
          { name: "0001-a.md", text: withLink("Status: accepted", "[0020](0020-p.md)") },
          { name: "0020-p.md", text: adr("Status: proposed") },
        ],
        {},
      );
      const body = result._unsafeUnwrap()[0]?.body ?? "";
      expect(body).toContain("See 0020 for more.");
      expect(body).not.toContain("0020-p.md");
    });
  });
});
