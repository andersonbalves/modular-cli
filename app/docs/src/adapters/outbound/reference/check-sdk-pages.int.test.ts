import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkSdkPages, readSdkVocabulary } from "./check-sdk-pages.ts";

let snapshot: string;
beforeEach(async () => {
  snapshot = await mkdtemp(join(tmpdir(), "sdk-pages-"));
});
afterEach(() => rm(snapshot, { recursive: true, force: true }));

const sdkEntry = () => join(snapshot, "app/api/packages/sdk/dist/index.js");
const write = async (path: string, text: string) => {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, text);
};
const port = (id: number, name: string, type: string) => ({
  id,
  name,
  kind: 1024,
  variant: "declaration",
  type: { type: "reference", name: type },
});
const reference = {
  children: [
    {
      id: 1,
      name: "AddonContext",
      kind: 256,
      variant: "declaration",
      children: [port(2, "config", "ConfigPort")],
    },
    {
      id: 3,
      name: "HeadlessContext",
      kind: 256,
      variant: "declaration",
      children: [port(4, "ui", "UiPort")],
    },
  ],
};
const project = async (pages: Record<string, string[]>) => {
  await write(
    sdkEntry(),
    'export const BLOCK_KINDS = ["table", "keyValue"]; export const ERROR_CATEGORIES = ["NOT_FOUND"];',
  );
  await write(join(snapshot, "app/docs/generated/sdk.json"), JSON.stringify(reference));
  for (const [folder, names] of Object.entries(pages))
    for (const name of names)
      await write(join(snapshot, "app/docs/content/docs/addons", folder, name), "");
};
const complete = {
  "sdk/portas": ["index.mdx", "config.mdx", "ui.mdx"],
  "respostas/blocos": ["index.mdx", "table.mdx", "key-value.mdx"],
  "respostas/erros": ["index.mdx", "not-found.mdx"],
};

describe("readSdkVocabulary", () => {
  it("returns the block kinds and error categories of the built SDK", async () => {
    await project({});
    expect(await readSdkVocabulary(sdkEntry())).toEqual({
      blockKinds: ["table", "keyValue"],
      categories: ["NOT_FOUND"],
    });
  });
  it("fails naming the file when it cannot import it", async () => {
    await expect(readSdkVocabulary(sdkEntry())).rejects.toThrow(/index\.js.*task docs:build/);
  });
});

describe("checkSdkPages", () => {
  it("accepts a page for every port, block kind and category", async () => {
    await project(complete);
    await expect(checkSdkPages(snapshot)).resolves.toBeUndefined();
  });
  it("fails naming a missing page", async () => {
    await project({ ...complete, "respostas/blocos": ["table.mdx"] });
    await expect(checkSdkPages(snapshot)).rejects.toThrow(/key-value\.mdx/);
  });
  it("fails naming an orphan page", async () => {
    await project({ ...complete, "sdk/portas": [...complete["sdk/portas"], "storage.mdx"] });
    await expect(checkSdkPages(snapshot)).rejects.toThrow(/storage\.mdx/);
  });
});
