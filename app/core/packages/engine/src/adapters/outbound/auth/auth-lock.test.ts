import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { withAuthLock } from "./auth-lock.js";

test("REQ-AUTH-06 waits for a competing lock and can be cancelled", async () => {
  const root = await mkdtemp(join(tmpdir(), "auth-lock-direct-"));
  const metadata = { pid: process.pid, hostname: "test", startedAt: "now", command: "test" };
  try {
    let release = () => {};
    let entered = () => {};
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const held = withAuthLock(root, metadata, new AbortController().signal, async () => {
      entered();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    await ready;
    const controller = new AbortController();
    const waiting = withAuthLock(root, metadata, controller.signal, async () => "unexpected");
    controller.abort();
    await expect(waiting).rejects.toThrow("cancelled");
    release();
    await held;
    expect(await withAuthLock(root, metadata, new AbortController().signal, async () => "ok")).toBe(
      "ok",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("REQ-AUTH-06 serializes independent processes under the auth lock", async () => {
  const root = await mkdtemp(join(tmpdir(), "auth-lock-"));
  try {
    const moduleUrl = pathToFileURL(
      resolve("packages/engine/dist/adapters/outbound/auth/auth-lock.js"),
    ).href;
    const script = `import { withAuthLock } from ${JSON.stringify(moduleUrl)}; import { appendFile } from "node:fs/promises"; const [root, id] = process.argv.slice(1); await withAuthLock(root, {pid:process.pid,hostname:"test",startedAt:"now",command:"test"}, new AbortController().signal, async () => { await appendFile(root+"/events", id+" start\\n"); await new Promise(r => setTimeout(r, 100)); await appendFile(root+"/events", id+" end\\n"); });`;
    const run = (id: string) =>
      new Promise<void>((resolveRun, reject) => {
        const child = spawn(process.execPath, ["--input-type=module", "-e", script, root, id], {
          stdio: "pipe",
        });
        let errors = "";
        child.stderr.on("data", (chunk: Buffer) => {
          errors += chunk.toString();
        });
        child.on("error", reject);
        child.on("exit", (code) => (code === 0 ? resolveRun() : reject(new Error(errors))));
      });
    await Promise.all([run("one"), run("two")]);
    const lines = (await readFile(join(root, "events"), "utf8")).trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]?.replace(" start", " end")).toBe(lines[1]);
    expect(lines[2]?.replace(" start", " end")).toBe(lines[3]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("REQ-AUTH-06 two processes refresh the same expired session only once", async () => {
  const root = await mkdtemp(join(tmpdir(), "auth-refresh-"));
  try {
    await mkdir(join(root, "auth"));
    await writeFile(
      join(root, "auth", "tokens.json"),
      JSON.stringify({
        schemaVersion: 1,
        accessToken: "old",
        refreshToken: "refresh",
        expiresAt: 0,
        scopes: ["openid"],
        claims: { sub: "u", name: "User" },
      }),
      { mode: 0o600 },
    );
    const dist = resolve("packages/engine/dist");
    const lockUrl = pathToFileURL(join(dist, "adapters/outbound/auth/auth-lock.js")).href;
    const storeUrl = pathToFileURL(join(dist, "adapters/outbound/auth/token-store.js")).href;
    const flowUrl = pathToFileURL(join(dist, "application/auth/refresh/refresh.flow.js")).href;
    const script = `import {withAuthLock} from ${JSON.stringify(lockUrl)}; import {createTokenStore} from ${JSON.stringify(storeUrl)}; import {refreshFlow} from ${JSON.stringify(flowUrl)}; import {appendFile} from "node:fs/promises"; const root=process.argv[1]; const signal=new AbortController().signal; const metadata={pid:process.pid,hostname:"test",startedAt:"now",command:"test"}; const payload=Buffer.from(JSON.stringify({sub:"u",name:"User"})).toString("base64url"); const result=await refreshFlow({issuer:"https://id.example",clientId:"cli",tokenEndpoint:"https://id.example/token",now:()=>1000,store:createTokenStore(root),withAuthLock:fn=>withAuthLock(root,metadata,signal,fn),fetcher:async()=>{await appendFile(root+"/calls","call\\n"); await new Promise(r=>setTimeout(r,100)); return Response.json({access_token:"h."+payload+".s",refresh_token:"new",expires_in:60})}}, {kind:"expired"}, signal); if(result.isErr()) process.exit(1);`;
    const run = () =>
      new Promise<void>((resolveRun, reject) => {
        const child = spawn(process.execPath, ["--input-type=module", "-e", script, root], {
          stdio: "pipe",
        });
        let errors = "";
        child.stderr.on("data", (chunk: Buffer) => {
          errors += chunk.toString();
        });
        child.on("error", reject);
        child.on("exit", (code) => (code === 0 ? resolveRun() : reject(new Error(errors))));
      });
    await Promise.all([run(), run()]);
    expect((await readFile(join(root, "calls"), "utf8")).trim().split("\n")).toEqual(["call"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
