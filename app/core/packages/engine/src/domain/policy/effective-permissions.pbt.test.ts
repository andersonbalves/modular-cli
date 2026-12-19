import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { effectivePermissions } from "./effective-permissions.js";
import { testPolicy } from "./policy-fixtures.js";

describe("REQ-POL-04 effectivePermissions", () => {
  test("effective ⊆ declared ∩ ceiling, and community auth is false (property)", () => {
    const names = fc.constantFrom("A", "B", "HOME", "TOKEN");
    const programs = fc.constantFrom("devin", "bash", "node");
    const input = fc.record({
      packageName: fc.constantFrom("@acme/skills", "@x/y", "@modular-cli/addon-manager"),
      trustTier: fc.constantFrom("builtin", "official", "community"),
      origin: fc.constantFrom("registry", "tarball", "local"),
      declared: fc.record(
        {
          auth: fc.boolean(),
          env: fc.array(names, { maxLength: 4 }),
          spawn: fc.array(programs, { maxLength: 3 }),
        },
        { requiredKeys: [] },
      ),
      grantedEnv: fc.array(names, { maxLength: 4 }),
      grantedSpawn: fc.array(programs, { maxLength: 3 }),
    });
    fc.assert(
      fc.property(input, (value) => {
        const { effective } = effectivePermissions(testPolicy, value);
        const ceiling =
          value.trustTier === "community"
            ? testPolicy.communityCeiling
            : ([...testPolicy.modules, ...testPolicy.catalog].find(
                (entry) => entry.packageName === value.packageName,
              )?.ceiling ?? { auth: false, env: [], spawn: [] });
        for (const name of effective.env) {
          expect(value.declared.env ?? []).toContain(name);
          expect(ceiling.env.includes("*") || ceiling.env.includes(name)).toBe(true);
        }
        for (const name of effective.spawn) {
          expect(value.declared.spawn ?? []).toContain(name);
          expect(ceiling.spawn.includes("*") || ceiling.spawn.includes(name)).toBe(true);
          // Only a development directory may skip the grant.
          if (value.trustTier === "community" && value.origin !== "local") {
            expect(value.grantedSpawn).toContain(name);
          }
        }
        if (effective.auth) {
          expect(value.origin).toBe("registry");
          expect(value.declared.auth).toBe(true);
          expect(ceiling.auth).toBe(true);
          expect(value.trustTier).not.toBe("community");
        }
      }),
    );
  });
});
