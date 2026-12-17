import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { writeFileAtomic } from "../filesystem/atomic-write.js";

export interface StoredTokens {
  readonly schemaVersion: 1;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresAt: number;
  readonly scopes: readonly string[];
  readonly claims: Readonly<{ sub: string; name: string }>;
}

export interface TokenStorePort {
  read(): Promise<StoredTokens | null>;
  /** Caller holds the auth lock for writes and deletes. */
  write(tokens: StoredTokens): Promise<void>;
  delete(): Promise<void>;
}

const decode = (value: unknown): StoredTokens => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid token store");
  const raw = value as Record<string, unknown>;
  const claims = raw["claims"];
  if (
    raw["schemaVersion"] !== 1 ||
    typeof raw["accessToken"] !== "string" ||
    typeof raw["refreshToken"] !== "string" ||
    typeof raw["expiresAt"] !== "number" ||
    !Number.isFinite(raw["expiresAt"]) ||
    !Array.isArray(raw["scopes"]) ||
    !raw["scopes"].every((scope: unknown) => typeof scope === "string") ||
    typeof claims !== "object" ||
    claims === null ||
    !("sub" in claims) ||
    !("name" in claims) ||
    typeof claims.sub !== "string" ||
    typeof claims.name !== "string"
  )
    throw new Error("Invalid token store");
  return {
    schemaVersion: 1,
    accessToken: raw["accessToken"],
    refreshToken: raw["refreshToken"],
    expiresAt: raw["expiresAt"],
    scopes: [...raw["scopes"]],
    claims: { sub: claims.sub, name: claims.name },
  };
};

export const createTokenStore = (root: string): TokenStorePort => {
  const path = join(root, "auth", "tokens.json");
  return {
    async read() {
      let text: string;
      try {
        text = await readFile(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
      return decode(JSON.parse(text));
    },
    write: (tokens) => writeFileAtomic(path, JSON.stringify(tokens), { mode: 0o600 }),
    delete: () => rm(path, { force: true }),
  };
};
