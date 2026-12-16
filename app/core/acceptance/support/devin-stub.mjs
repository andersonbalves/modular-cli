import { createPublicKey, verify } from "node:crypto";

/** Local test API: every request must carry a JWT signed by the mock issuer. */
export const createDevinHandler =
  ({ issuer, jwksUrl, fetcher = fetch, now = Date.now, requests = [] }) =>
  async (request) => {
    const url = new URL(request.url);
    // Observability acceptance reads what the stub received (D7): the `traceparent` of each sessions call.
    if (url.pathname === "/_requests") {
      if (request.method === "DELETE") {
        requests.length = 0;
        return new Response(null, { status: 204 });
      }
      return request.method === "GET"
        ? Response.json(requests)
        : new Response(null, { status: 405 });
    }
    if (request.method === "GET" && ["/sessions", "/v1/sessions"].includes(url.pathname)) {
      requests.push({ path: url.pathname, traceparent: request.headers.get("traceparent") });
    }
    if (request.method !== "GET" || !["/sessions", "/v1/sessions"].includes(url.pathname))
      return new Response(null, { status: 404 });
    try {
      const token = /^Bearer ([^ ]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
      const parts = token?.split(".");
      if (!parts || parts.length !== 3) throw new Error("invalid token");
      const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
      const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString());
      if (
        header.alg !== "RS256" ||
        typeof header.kid !== "string" ||
        claims.iss !== issuer ||
        typeof claims.sub !== "string" ||
        typeof claims.exp !== "number" ||
        claims.exp <= now() / 1000
      )
        throw new Error("invalid claims");
      const response = await fetcher(jwksUrl);
      if (!response.ok) throw new Error("jwks unavailable");
      const jwks = await response.json();
      const key = jwks.keys?.find((item) => item.kid === header.kid && item.kty === "RSA");
      if (
        !key ||
        !verify(
          "RSA-SHA256",
          Buffer.from(`${parts[0]}.${parts[1]}`),
          createPublicKey({ key, format: "jwk" }),
          Buffer.from(parts[2], "base64url"),
        )
      )
        throw new Error("invalid signature");
      return Response.json([{ id: "sess-1", status: "running", title: "Sessão de exemplo" }]);
    } catch {
      return new Response("Unauthorized", { status: 401 });
    }
  };
