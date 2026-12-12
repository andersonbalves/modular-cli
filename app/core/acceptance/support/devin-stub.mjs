import { createPublicKey, verify } from "node:crypto";

/** Local test API: every request must carry a JWT signed by the mock issuer. */
export const createDevinHandler =
  ({ issuer, jwksUrl, fetcher = fetch, now = Date.now }) =>
  async (request) => {
    const url = new URL(request.url);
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
