import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createTokenStore } from "./token-store.js";

test("REQ-AUTH-03 stores tokens atomically with owner-only mode and deletes them", async () => {
  const root = await mkdtemp(join(tmpdir(), "auth-store-"));
  try {
    const store = createTokenStore(root);
    const path = join(root, "auth", "tokens.json");
    const tokens = {
      schemaVersion: 1 as const,
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: 123,
      scopes: ["openid"],
      claims: { sub: "user", name: "User" },
    };
    expect(await store.read()).toBeNull();
    await store.write(tokens);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await store.read()).toEqual(tokens);
    await store.write({ ...tokens, accessToken: "new" });
    expect(JSON.parse(await readFile(path, "utf8")).accessToken).toBe("new");
    const writes = (async () => {
      for (let i = 0; i < 20; i++)
        await store.write({ ...tokens, accessToken: String(i).repeat(2048) });
    })();
    for (let i = 0; i < 40; i++) expect((await store.read())?.schemaVersion).toBe(1);
    await writes;
    await store.delete();
    expect(await store.read()).toBeNull();
    await store.delete();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("REQ-AUTH-03 rejects corrupted stored credentials", async () => {
  const root = await mkdtemp(join(tmpdir(), "auth-corrupt-"));
  try {
    await mkdir(join(root, "auth"));
    const path = join(root, "auth", "tokens.json");
    for (const contents of ["not json", "{}", JSON.stringify({ schemaVersion: 2 })]) {
      await writeFile(path, contents);
      await expect(createTokenStore(root).read()).rejects.toThrow();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
