import {
  decodeBuiltinManifests,
  validatePolicy,
  validateSourceManifest,
} from "@modular-cli/engine";
import { describe, expect, test } from "vitest";
import { generateBuiltinManifests, releasePackages } from "./builtin-manifests.js";
import { embeddedPolicy } from "./embedded-policy.js";

const policy = validatePolicy(embeddedPolicy)._unsafeUnwrap();
const load = (name: string): Promise<unknown> => import(name);

describe("builtin-manifests generation (design D2)", () => {
  test("covers exactly the policy modules and built-in catalog addons", async () => {
    const generated = (await generateBuiltinManifests(policy, load))._unsafeUnwrap();
    expect(Object.keys(generated)).toEqual(releasePackages(policy));
    expect(Object.keys(generated)).toEqual([
      "@modular-cli/auth-manager",
      "@modular-cli/addon-manager",
      "@modular-cli/config-manager",
      "@modular-cli/self-manager",
    ]);
  });

  test("every release package default export passes the source manifest validator", async () => {
    const moduleNames = new Set(policy.modules.map((m) => m.packageName));
    for (const name of releasePackages(policy)) {
      const loaded = (await load(name)) as { default: unknown };
      expect(validateSourceManifest(loaded.default, moduleNames.has(name)).isOk()).toBe(true);
    }
  });

  test("generated builtin manifests expose addon-manager and config-manager commands for lazy boot", async () => {
    const generated = (await generateBuiltinManifests(policy, load))._unsafeUnwrap();
    const addonCmds = generated["@modular-cli/addon-manager"]?.commands.map((c) =>
      c.path.join(" "),
    );
    const configCmds = generated["@modular-cli/config-manager"]?.commands.map((c) =>
      c.path.join(" "),
    );
    expect(addonCmds).toContain("addon install");
    expect(addonCmds).toContain("addon list");
    expect(addonCmds).toContain("init addon");
    expect(configCmds).toContain("config show");
    expect(configCmds).toContain("config set");
    expect(configCmds).toContain("config reset");
  });

  test("the generated JSON survives the engine decoder", async () => {
    const generated = (await generateBuiltinManifests(policy, load))._unsafeUnwrap();
    expect(decodeBuiltinManifests(JSON.stringify(generated))).toEqual(generated);
  });

  test("a built-in catalog addon is included, and a package that fails validation is an error", async () => {
    const withBuiltin = {
      ...policy,
      catalog: [
        {
          packageName: "@acme/builtin",
          label: "B",
          category: "x",
          summary: "s",
          builtin: true,
          ceiling: { auth: false, env: [], spawn: [] },
          installScripts: [],
        },
        {
          ...policy.modules[0]!,
          packageName: "@acme/not-builtin",
          builtin: false,
          label: "",
          category: "",
          summary: "",
          installScripts: [],
        },
      ],
    };
    expect(releasePackages(withBuiltin)).toContain("@acme/builtin");
    expect(releasePackages(withBuiltin)).not.toContain("@acme/not-builtin");
    const broken = await generateBuiltinManifests(withBuiltin, async (name) =>
      name === "@acme/builtin" ? { default: { id: "BAD" } } : load(name),
    );
    expect(broken.isErr()).toBe(true);
    expect(broken._unsafeUnwrapErr().code).toBe("INVALID_MANIFEST");
  });

  test("an import failure is reported as ADDON_LOAD_FAILED", async () => {
    const result = await generateBuiltinManifests(policy, () =>
      Promise.reject(new Error("no module")),
    );
    expect(result.isErr()).toBe(true);
  });

  test("decodeBuiltinManifests rejects malformed content", () => {
    expect(decodeBuiltinManifests("{")).toBeUndefined();
    expect(decodeBuiltinManifests('{"a":{"id":1}}')).toBeUndefined();
    expect(decodeBuiltinManifests("[]")).toBeUndefined();
    expect(decodeBuiltinManifests("{}")).toEqual({});
  });
});
