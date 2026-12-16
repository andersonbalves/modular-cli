import fc from "fast-check";
import { describe, expect, expectTypeOf, test, vi } from "vitest";
import type { CliError } from "../errors/cli-error.js";
import { API_VERSION } from "./api-version.js";
import { defineCommand, type CommandDefinition } from "./command-definition.js";
import { defineAddon, type AddonManifest } from "./manifest.js";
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

const errorOf = (value: unknown): CliError => validateManifest(value)._unsafeUnwrapErr();
const codeOf = (value: unknown): string => {
  const error = errorOf(value);
  return `${error.category}/${error.code}`;
};

describe("REQ-ADDON-01 manifest shape", () => {
  test("a valid manifest decodes unchanged", () => {
    const value = manifest({
      permissions: { auth: true, env: ["GITHUB_TOKEN"] },
      commandPrefix: "skills",
      configFields: [{ key: "region", description: "Região", type: "string", required: true }],
      loadConfigSchema: () => Promise.resolve({ "~standard": {} }),
    });
    expect(validateManifest(value)._unsafeUnwrap()).toEqual(value);
  });

  test("missing and wrong fields are reported together", () => {
    const { id: _id, ...withoutId } = manifest({ commands: "skills list" });
    const error = errorOf(withoutId);
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/INVALID_MANIFEST");
    expect(error.message).toContain("id");
    expect(error.message).toContain("commands");
  });

  test("non-object inputs never throw", () => {
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    const throwing = {
      get id(): string {
        throw new Error("getter");
      },
    };
    for (const value of [
      null,
      undefined,
      1,
      "x",
      () => 1,
      [],
      circular,
      throwing,
      new Proxy({}, {}),
    ]) {
      expect(codeOf(value)).toBe("VALIDATION/INVALID_MANIFEST");
    }
  });

  test("a throwing getter is reported, not thrown", () => {
    const hostile = manifest();
    Object.defineProperty(hostile, "name", {
      get() {
        throw new Error("boom");
      },
    });
    expect(codeOf(hostile)).toBe("VALIDATION/INVALID_MANIFEST");
  });

  test("the failure names the addon id when known", () => {
    expect(errorOf(manifest({ name: 1 })).details).toEqual({ addon: "skills" });
  });

  test("wrong optional fields are reported", () => {
    const error = errorOf(
      manifest({
        permissions: "x",
        configFields: [{ key: "", type: "bad", required: 1 }, 3],
        loadConfigSchema: 1,
        commandPrefix: "Bad Prefix",
      }),
    );
    for (const name of [
      "permissions",
      "configFields[0].key",
      "configFields[0].type",
      "configFields[1]",
      "loadConfigSchema",
      "commandPrefix",
    ]) {
      expect(error.message).toContain(name);
    }
  });

  test("configFields keep the secret flag", () => {
    const value = defineAddon({
      ...manifest(),
      apiVersion: API_VERSION,
      configFields: [{ key: "token", description: "Token", type: "string", secret: true }],
    });
    expect(validateManifest(value)._unsafeUnwrap().configFields).toEqual(value.configFields);
  });

  test("a non-boolean secret flag is rejected", () => {
    const value = manifest({
      configFields: [{ key: "token", description: "Token", type: "string", secret: "yes" }],
    });
    expect(errorOf(value).message).toContain("configFields[0].secret");
  });

  test("a reserved commandPrefix is rejected", () => {
    expect(errorOf(manifest({ commandPrefix: "login" })).message).toContain("commandPrefix");
  });
});

describe("REQ-ADDON-03 apiVersion", () => {
  test("API_VERSION is 1", () => {
    expect(API_VERSION).toBe(1);
  });

  test("version 2 is unsupported with details", () => {
    const error = errorOf(manifest({ apiVersion: 2 }));
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/UNSUPPORTED_API_VERSION");
    expect(error.details).toEqual({ received: 2, supported: "1" });
    expect(error.hint).toBe("Atualize a CLI ou instale uma versão compatível do addon.");
  });

  test("an unknown version stops the pipeline even when the rest of the shape is foreign", () => {
    expect(codeOf({ apiVersion: 7, whatever: true })).toBe("VALIDATION/UNSUPPORTED_API_VERSION");
  });

  test("missing or non-numeric version names apiVersion", () => {
    const { apiVersion: _v, ...without } = manifest();
    expect(codeOf(without)).toBe("VALIDATION/INVALID_MANIFEST");
    expect(errorOf(without).message).toContain("apiVersion");
    expect(errorOf(manifest({ apiVersion: "1" })).message).toContain("apiVersion");
  });
});

describe("REQ-ADDON-02 addon id", () => {
  test("uppercase is rejected naming id", () => {
    const error = errorOf(manifest({ id: "MySkills" }));
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/INVALID_MANIFEST");
    expect(error.message).toContain("id");
  });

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

  test("boundary lengths", () => {
    expect(isValidAddonId("a".repeat(40))).toBe(true);
    expect(isValidAddonId("a".repeat(41))).toBe(false);
    expect(isValidAddonId("")).toBe(false);
    expect(isValidAddonId(5)).toBe(false);
  });
});

describe("REQ-ADDON-04 command definition", () => {
  test("duplicate paths name the path", () => {
    const error = errorOf(manifest({ commands: [command(), command()] }));
    expect(error.code).toBe("INVALID_MANIFEST");
    expect(error.message).toContain("skills list");
    expect(error.message).toContain("duplicado");
  });

  test("a variadic argument must be last", () => {
    const error = errorOf(
      manifest({
        commands: [
          command(["skills", "add"], {
            args: [{ name: "files", variadic: true }, { name: "dest" }],
          }),
        ],
      }),
    );
    expect(error.code).toBe("INVALID_MANIFEST");
    expect(error.message).toContain("skills add");
    expect(error.message).toContain("files");
  });

  test("a variadic argument in last position is fine", () => {
    const value = manifest({
      commands: [
        command(["skills", "add"], {
          args: [
            { name: "dest", required: true },
            { name: "files", variadic: true },
          ],
        }),
      ],
    });
    expect(validateManifest(value).isOk()).toBe(true);
  });

  test("paths need non-empty kebab-case segments", () => {
    for (const path of [[], ["Skills"], ["skills", ""], ["skills", "a_b"], "skills", [1]]) {
      expect(errorOf(manifest({ commands: [command(path as string[])] })).message).toContain(
        "path",
      );
    }
  });

  test("summary, description, examples, args and options are checked", () => {
    const bad = command(["skills", "bad"], {
      summary: "",
      description: 1,
      examples: [1],
      args: [{ name: "Bad", required: "x", variadic: 1, description: 2 }, 5],
      options: [{ name: "x", type: "date", short: "ab", required: 1, description: 3 }, 5],
    });
    const message = errorOf(manifest({ commands: [bad] })).message;
    for (const part of [
      "summary",
      "description",
      "examples",
      "args[0].name",
      "args[0].required",
      "args[0].variadic",
      "args[1]",
      "options[0].type",
      "options[0].short",
      "options[1]",
    ]) {
      expect(message).toContain(part);
    }
    expect(
      errorOf(manifest({ commands: [command(["skills", "x"], { args: "a", options: "b" })] }))
        .message,
    ).toContain("args");
  });

  test("non-object commands and non-function loaders are reported", () => {
    expect(errorOf(manifest({ commands: [1] })).message).toContain("commands[0]");
    const message = errorOf(
      manifest({
        commands: [command(["skills", "x"], { loadHeadless: 1, loadTui: 2, resolveMode: 3 })],
      }),
    ).message;
    for (const key of ["loadHeadless", "loadTui", "resolveMode"]) expect(message).toContain(key);
  });

  test("options, examples and loaders survive decoding", () => {
    const value = manifest({
      commands: [
        command(["skills", "list"], {
          description: "Detalhes",
          examples: ["modular-cli skills list"],
          options: [
            { name: "all", short: "a", type: "boolean", description: "Todos", required: false },
          ],
          resolveMode: () => "headless",
          loadTui: () => Promise.resolve({ View: () => null }),
        }),
      ],
    });
    expect(validateManifest(value)._unsafeUnwrap()).toEqual(value);
  });
});

describe("REQ-ADDON-05 lazy loaders", () => {
  test("validation never calls a loader or a resolver", () => {
    const loadHeadless = vi.fn(() =>
      Promise.resolve({
        execute: () => {
          throw new Error("no");
        },
      }),
    );
    const loadTui = vi.fn(() => Promise.resolve({ View: () => null }));
    const loadConfigSchema = vi.fn(() => Promise.resolve({ "~standard": {} }));
    const resolveMode = vi.fn(() => "headless" as const);
    const value = manifest({
      loadConfigSchema,
      commands: [command(["skills", "list"], { loadHeadless, loadTui, resolveMode })],
    });
    expect(validateManifest(value).isOk()).toBe(true);
    for (const spy of [loadHeadless, loadTui, loadConfigSchema, resolveMode]) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

describe("REQ-ADDON-07 namespace in manifests", () => {
  test("reserved root", () => {
    const error = errorOf(manifest({ commands: [command(["login"])] }));
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/RESERVED_COMMAND_ROOT");
    expect(error.details).toEqual({ path: "login" });
  });

  test("root outside the prefix", () => {
    const error = errorOf(manifest({ commandPrefix: "skills", commands: [command(["deploy"])] }));
    expect(error.code).toBe("COMMAND_OUTSIDE_NAMESPACE");
    expect(error.details).toEqual({ path: "deploy", prefix: "skills" });
  });

  test("the prefix defaults to the addon id", () => {
    expect(errorOf(manifest({ commands: [command(["deploy"])] })).details).toEqual({
      path: "deploy",
      prefix: "skills",
    });
  });

  test("governed group with an owned noun is accepted", () => {
    const value = manifest({ commandPrefix: "skills", commands: [command(["list", "skills"])] });
    expect(validateManifest(value).isOk()).toBe(true);
  });

  test("mixed issues are INVALID_MANIFEST and list everything", () => {
    const error = errorOf(manifest({ name: 1, commands: [command(["login"])] }));
    expect(error.code).toBe("INVALID_MANIFEST");
    expect(error.message).toContain("name");
    expect(error.message).toContain("login");
  });

  test("two namespace violations of the same kind keep the first code", () => {
    const error = errorOf(manifest({ commands: [command(["login"]), command(["help"])] }));
    expect(error.code).toBe("RESERVED_COMMAND_ROOT");
    expect(error.details).toEqual({ path: "login" });
  });
});

describe("REQ-ADDON-08 permissions", () => {
  test("invalid env names", () => {
    expect(errorOf(manifest({ permissions: { env: ["path"] } })).message).toContain(
      "permissions.env",
    );
    expect(errorOf(manifest({ permissions: { env: "PATH" } })).message).toContain(
      "permissions.env",
    );
    expect(errorOf(manifest({ permissions: { auth: "yes" } })).message).toContain(
      "permissions.auth",
    );
  });

  test("trustTier and unknown fields are stripped", () => {
    const decoded = validateManifest(
      manifest({
        trustTier: "builtin",
        extra: 1,
        permissions: { auth: true, trustTier: "builtin" },
      }),
    )._unsafeUnwrap();
    expect(decoded).not.toHaveProperty("trustTier");
    expect(decoded).not.toHaveProperty("extra");
    expect(decoded.permissions).toEqual({ auth: true });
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
});

describe("type-level contract", () => {
  test("the validator's output type is AddonManifest", () => {
    const result = validateManifest({});
    expectTypeOf(result._unsafeUnwrapErr).returns.toEqualTypeOf<CliError>();
    expectTypeOf<Parameters<typeof validateManifest>[0]>().toEqualTypeOf<unknown>();
    if (result.isOk()) expectTypeOf(result.value).toEqualTypeOf<AddonManifest>();
  });

  test("defineAddon and defineCommand preserve literal types", () => {
    const list = defineCommand({
      path: ["skills", "list"],
      summary: "Lista",
      loadHeadless: () =>
        Promise.resolve({
          execute: () => {
            throw new Error("x");
          },
        }),
    });
    expectTypeOf(list.path).toEqualTypeOf<readonly ["skills", "list"]>();
    const addon = defineAddon({
      id: "skills",
      name: "Skills",
      version: "1.0.0",
      apiVersion: 1,
      description: "d",
      commands: [list],
    });
    expectTypeOf(addon.id).toEqualTypeOf<"skills">();
    expectTypeOf(addon.apiVersion).toEqualTypeOf<1>();
    expectTypeOf(addon.commands[0].path).toEqualTypeOf<readonly ["skills", "list"]>();
    expectTypeOf(addon).toExtend<AddonManifest>();
    expectTypeOf(list).toExtend<CommandDefinition>();
    defineAddon({
      id: "a",
      name: "A",
      version: "1",
      // @ts-expect-error apiVersion 2 is not part of the contract
      apiVersion: 2,
      description: "d",
      commands: [],
    });
  });
});
