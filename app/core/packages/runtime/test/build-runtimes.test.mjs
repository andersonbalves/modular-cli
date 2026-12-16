import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { downloadRelease, verifyRelease } from "../build-runtimes.mjs";

test("REQ-RT-02 rejects tampered archives and invalid signatures", async () => {
  const dir = await mkdtemp(join(tmpdir(), "runtime-verification-"));
  try {
    await cp(join(dirname(fileURLToPath(import.meta.url)), "fixtures"), dir, { recursive: true });
    const name = "node-fixture.tar.xz";
    const verify = () =>
      verifyRelease({
        checksumsPath: join(dir, "SHASUMS256.txt"),
        signaturePath: join(dir, "SHASUMS256.txt.sig"),
        keyringPath: join(dir, "trusted.gpg"),
        archives: [{ name, path: join(dir, name) }],
      });
    await verify();
    const archive = await readFile(join(dir, name));
    await writeFile(join(dir, name), "tampered archive fixture");
    await assert.rejects(verify, /node-fixture\.tar\.xz/);
    await writeFile(join(dir, name), archive);
    const signature = await readFile(join(dir, "SHASUMS256.txt.sig"));
    signature[signature.length - 1] ^= 1;
    await writeFile(join(dir, "SHASUMS256.txt.sig"), signature);
    await assert.rejects(verify, /signature/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("REQ-RT-02 reuses only checksum-verified cached archives", async () => {
  const dir = await mkdtemp(join(tmpdir(), "runtime-cache-"));
  const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
  const fetched = [];
  const fetcher = async (url) => {
    const name = new URL(url).pathname.split("/").pop();
    fetched.push(name);
    return new Response(await readFile(join(fixtureDir, name)));
  };
  try {
    const options = {
      cacheDir: dir,
      keyringPath: join(fixtureDir, "trusted.gpg"),
      archiveNames: ["node-fixture.tar.xz"],
      fetcher,
    };
    const first = await downloadRelease("26.15.0", options);
    assert.deepEqual(fetched, ["SHASUMS256.txt", "SHASUMS256.txt.sig", "node-fixture.tar.xz"]);
    fetched.length = 0;
    await downloadRelease("26.15.0", options);
    assert.deepEqual(fetched, ["SHASUMS256.txt", "SHASUMS256.txt.sig"]);
    await writeFile(first[0].path, "tampered cache");
    await assert.rejects(() => downloadRelease("26.15.0", options), /node-fixture\.tar\.xz/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
