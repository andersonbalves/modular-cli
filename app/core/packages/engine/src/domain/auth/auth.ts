import { createHash } from "node:crypto";

export const verifierFromBytes = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64url");
export const stateFromBytes = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64url");
export const pkceChallenge = (verifier: string): string =>
  createHash("sha256").update(verifier).digest("base64url");
export const sameState = (expected: string, actual: string | null): boolean =>
  actual !== null && actual === expected;

export const authorizationUrl = (
  endpoint: string,
  input: Readonly<{
    clientId: string;
    redirectUri: string;
    scopes: readonly string[];
    state: string;
    challenge: string;
  }>,
): string => {
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries({
    response_type: "code",
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    scope: input.scopes.join(" "),
    state: input.state,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
  }))
    url.searchParams.set(key, value);
  return url.toString();
};

export const decodeClaims = (token: string): Readonly<{ sub: string; name: string }> | null => {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const value: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (
      typeof value !== "object" ||
      value === null ||
      !("sub" in value) ||
      !("name" in value) ||
      typeof value.sub !== "string" ||
      typeof value.name !== "string"
    )
      return null;
    return { sub: value.sub, name: value.name };
  } catch {
    return null;
  }
};

export const isExpired = (expiresAt: number, now: number): boolean => expiresAt <= now + 30_000;
