import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { createDevinHandler } from "./devin-stub.mjs";

test("D6 validates JWT signatures and expiry against JWKS", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const key = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256" };
  const handler = createDevinHandler({
    issuer: "http://issuer/default",
    jwksUrl: "http://issuer/jwks",
    fetcher: async () => Response.json({ keys: [key] }),
    now: () => 1000,
  });
  const jwt = (exp, signingKey = privateKey) => {
    const head = Buffer.from(JSON.stringify({ alg: "RS256", kid: "test" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({ iss: "http://issuer/default", sub: "u", exp }),
    ).toString("base64url");
    return `${head}.${body}.${sign("RSA-SHA256", Buffer.from(`${head}.${body}`), signingKey).toString("base64url")}`;
  };
  assert.equal(
    (
      await handler(
        new Request("http://localhost/sessions", {
          headers: { authorization: `Bearer ${jwt(100)}` },
        }),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await handler(
        new Request("http://localhost/sessions", {
          headers: { authorization: `Bearer ${jwt(1)}` },
        }),
      )
    ).status,
    401,
  );
  const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  assert.equal(
    (
      await handler(
        new Request("http://localhost/sessions", {
          headers: { authorization: `Bearer ${jwt(100, otherKey)}` },
        }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await handler(
        new Request("http://localhost/sessions", {
          headers: { authorization: "Bearer malformed" },
        }),
      )
    ).status,
    401,
  );
  assert.equal((await handler(new Request("http://localhost/sessions"))).status, 401);
});

test("D7 records the traceparent of every sessions request and serves them for the acceptance steps", async () => {
  const requests = [];
  const handler = createDevinHandler({
    issuer: "http://issuer/default",
    jwksUrl: "http://issuer/jwks",
    fetcher: async () => Response.json({ keys: [] }),
    requests,
  });
  const traceparent = `00-${"a".repeat(32)}-${"b".repeat(16)}-01`;
  await handler(new Request("http://localhost/sessions", { headers: { traceparent } }));
  await handler(new Request("http://localhost/v1/sessions"));
  await handler(new Request("http://localhost/unknown", { headers: { traceparent } }));

  const listed = await handler(new Request("http://localhost/_requests"));
  assert.equal(listed.status, 200);
  assert.deepEqual(await listed.json(), [
    { path: "/sessions", traceparent },
    { path: "/v1/sessions", traceparent: null },
  ]);

  const cleared = await handler(new Request("http://localhost/_requests", { method: "DELETE" }));
  assert.equal(cleared.status, 204);
  assert.deepEqual(await (await handler(new Request("http://localhost/_requests"))).json(), []);
});
