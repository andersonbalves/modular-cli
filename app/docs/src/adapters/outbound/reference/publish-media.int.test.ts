import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkGuidePages, publishMedia } from "./publish-media.ts";

let snapshot: string;
beforeEach(async () => {
  snapshot = await mkdtemp(join(tmpdir(), "media-"));
});
afterEach(() => rm(snapshot, { recursive: true, force: true }));

const catalog = (...ids: string[]) =>
  JSON.stringify({
    ok: true,
    data: [
      ...ids.map((id) => ({ id, kind: "component", title: id })),
      { id: "t", kind: "block", title: "t" },
    ],
  });
const media = async (...names: string[]) => {
  await mkdir(join(snapshot, "docs/media/components"), { recursive: true });
  for (const name of names) await writeFile(join(snapshot, `docs/media/components/${name}`), name);
  await writeFile(join(snapshot, "docs/media/gallery.gif"), "gallery");
  await mkdir(join(snapshot, "docs/media/addons"), { recursive: true });
  await writeFile(join(snapshot, "docs/media/addons/devin.gif"), "devin");
};
const target = (name: string) => join(snapshot, "app/docs/public/generated/media", name);

describe("publishMedia", () => {
  it("copies docs/media into the static assets when the GIFs match the catalog", async () => {
    await media("stack.gif", "select-list.gif");
    await publishMedia(snapshot, catalog("Stack", "SelectList"));
    expect(await readFile(target("components/stack.gif"), "utf8")).toBe("stack.gif");
    expect(await readFile(target("gallery.gif"), "utf8")).toBe("gallery");
    expect(await readFile(target("addons/devin.gif"), "utf8")).toBe("devin");
  });

  it("REQ-GIF-07 fails naming the Devin demo when it is missing", async () => {
    await media("stack.gif");
    await rm(join(snapshot, "docs/media/addons/devin.gif"));
    await expect(publishMedia(snapshot, catalog("Stack"))).rejects.toThrow(/devin\.gif/);
  });

  it("fails naming each missing GIF", async () => {
    await media("stack.gif");
    await expect(publishMedia(snapshot, catalog("Stack", "SelectList"))).rejects.toThrow(
      /select-list\.gif/,
    );
  });

  it("fails naming each orphan GIF", async () => {
    await media("stack.gif", "gone.gif");
    await expect(publishMedia(snapshot, catalog("Stack"))).rejects.toThrow(/gone\.gif/);
  });

  it("fails clearly when docs/media does not exist but components do", async () => {
    await expect(publishMedia(snapshot, catalog("Stack"))).rejects.toThrow(/stack\.gif/);
  });

  it("fails when the catalog cannot be read", async () => {
    await media();
    await expect(publishMedia(snapshot, "not json")).rejects.toThrow(/catalog/);
  });
});

describe("REQ-GUIDE-01 checkGuidePages", () => {
  const guides = async (...names: string[]) => {
    const dir = join(snapshot, "app/docs/content/docs/addons/componentes");
    await mkdir(dir, { recursive: true });
    for (const name of ["index.mdx", "meta.json", ...names]) await writeFile(join(dir, name), name);
  };

  it("passes when every catalog component has a guide page", async () => {
    await guides("stack.mdx", "select-list.mdx");
    await expect(
      checkGuidePages(snapshot, catalog("Stack", "SelectList")),
    ).resolves.toBeUndefined();
  });

  it("fails naming the component without a page and the page without a component", async () => {
    await guides("stack.mdx", "gone.mdx");
    const failure = checkGuidePages(snapshot, catalog("Stack", "SelectList"));
    await expect(failure).rejects.toThrow(/select-list\.mdx/);
    await expect(checkGuidePages(snapshot, catalog("Stack", "SelectList"))).rejects.toThrow(
      /gone\.mdx/,
    );
  });
});
