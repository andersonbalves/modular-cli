import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { isValidAddonId, validateManifest } from "./validate-manifest.js";

const command = (path: string[] = ["skills", "list"], extra: object = {}) => ({
  path,
  summary: "Lista as skills.",
  loadHeadless: () =>
    Promise.resolve({
      execute: () => {
        throw new Error("never");
      },
    }),
  ...extra,
});

const manifest = (extra: object = {}) => ({
  id: "skills",
  name: "Skills",
  version: "1.0.0",
  apiVersion: 1,
  description: "Gerencia skills.",
  commands: [command()],
  ...extra,
});

describe("REQ-ADDON-02 addon id", () => {
  test("property: accepted iff it matches the pattern and the length limit", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (text) => {
        expect(isValidAddonId(text)).toBe(
          /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(text) && text.length <= 40,
        );
      }),
    );
    const kebab = fc
      .array(fc.stringMatching(/^[a-z][a-z0-9]{0,6}$/), { minLength: 1, maxLength: 8 })
      .map((parts) => parts.join("-"));
    fc.assert(fc.property(kebab, (id) => isValidAddonId(id) === id.length <= 40));
  });
});

const segment = fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/);
const validManifestArb = fc
  .record({
    id: segment,
    sub: fc.array(segment, { minLength: 1, maxLength: 3 }),
    auth: fc.boolean(),
    env: fc.array(fc.stringMatching(/^[A-Z_][A-Z0-9_]{0,5}$/), { maxLength: 3 }),
    description: fc.string({ minLength: 1 }).filter((text) => text.trim() !== ""),
  })
  .map(({ id, sub, auth, env, description }) => {
    const cleanId = id.replace(/^(config|addon|self|login|logout|auth|help|version)$/, "x$1");
    return manifest({
      id: cleanId,
      description,
      permissions: { auth, env },
      commands: [command([cleanId, ...sub])],
    });
  });

describe("manifest properties", () => {
  test("never throws for arbitrary input", () => {
    fc.assert(
      fc.property(
        fc.anything({ withNullPrototype: true, withBigInt: true, withSet: true, withMap: true }),
        (value) => {
          expect(validateManifest(value).isOk()).toBeTypeOf("boolean");
        },
      ),
    );
    fc.assert(
      fc.property(fc.object({ maxDepth: 2 }), fc.object({ maxDepth: 2 }), (a, b) => {
        validateManifest({ ...manifest(), ...a, commands: [b] });
      }),
    );
  });

  test("valid manifests decode and the decoded output is idempotent", () => {
    fc.assert(
      fc.property(validManifestArb, (value) => {
        const first = validateManifest(value)._unsafeUnwrap();
        const second = validateManifest(first)._unsafeUnwrap();
        expect(second).toEqual(first);
        expect(first.id).toBe(value.id);
      }),
    );
  });

  test("valid executable-name lists round-trip", () => {
    const name = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9._-]{0,20}$/);
    fc.assert(
      fc.property(fc.array(name, { maxLength: 5 }), (spawn) => {
        const decoded = validateManifest(manifest({ permissions: { spawn } }))._unsafeUnwrap();
        expect(decoded.permissions?.spawn).toEqual(spawn);
      }),
    );
  });
});
