import { okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { testPolicy } from "../domain/policy/policy-fixtures.js";
import { createDeferredProviders, type ProviderLoaders } from "./deferred-providers.js";

/** Spy loaders that return fake adapter modules and record every load. */
const spyLoaders = () => {
  const npmClient = { view: vi.fn() };
  const createNpmClient = vi.fn(() => npmClient);
  const loaders = {
    npm: vi.fn(async () => ({ createNpmClient })),
    inspector: vi.fn(async () => ({ createManifestInspector: () => ({ inspect: vi.fn() }) })),
    scaffold: vi.fn(async () => ({ writeScaffoldProject: vi.fn(() => okAsync(undefined)) })),
    session: vi.fn(async () => ({ createSessionPort: vi.fn(() => ({ status: vi.fn() })) })),
    installation: vi.fn(async () => ({
      createInstallationPort: vi.fn(() => ({ status: vi.fn() })),
    })),
  };
  return { loaders, createNpmClient, npmClient };
};

const asLoaders = (loaders: ReturnType<typeof spyLoaders>["loaders"]) =>
  loaders as unknown as ProviderLoaders;

const idle = (loaders: ReturnType<typeof spyLoaders>["loaders"]) =>
  Object.values(loaders).every((loader) => loader.mock.calls.length === 0);

describe("REQ-GATE-11 deferred adapter providers", () => {
  test("building the providers loads no adapter", () => {
    const { loaders } = spyLoaders();
    createDeferredProviders({ loaders: asLoaders(loaders) });
    expect(idle(loaders)).toBe(true);
  });

  test("npm loads once per invocation and uses the bundled npm command", async () => {
    const { loaders, createNpmClient, npmClient } = spyLoaders();
    const providers = createDeferredProviders({
      loaders: asLoaders(loaders),
      npmCommand: { node: "/rt/node", cli: "/rt/npm-cli.js" },
    });

    const [first, second] = await Promise.all([providers.npm(), providers.npm()]);

    expect(first).toBe(npmClient);
    expect(second).toBe(npmClient);
    expect(loaders.npm).toHaveBeenCalledTimes(1);
    expect(createNpmClient).toHaveBeenCalledWith({
      npmBin: "/rt/node",
      npmArgs: ["/rt/npm-cli.js"],
    });
    expect(loaders.inspector).not.toHaveBeenCalled();
  });

  test("a failed load is retried on the next call instead of being memoized", async () => {
    const { loaders, npmClient } = spyLoaders();
    const real = loaders.npm.getMockImplementation()!;
    loaders.npm.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    loaders.npm.mockImplementation(real);
    const providers = createDeferredProviders({ loaders: asLoaders(loaders) });

    await expect(providers.npm()).rejects.toThrow("offline");
    await expect(providers.npm()).resolves.toBe(npmClient);
    expect(loaders.npm).toHaveBeenCalledTimes(2);
  });

  test("scaffold, session and installation load their adapter only when used", async () => {
    const { loaders } = spyLoaders();
    const providers = createDeferredProviders({ loaders: asLoaders(loaders) });

    (await providers.scaffold.writeProject("/dir", []))._unsafeUnwrap();
    expect(loaders.scaffold).toHaveBeenCalledTimes(1);
    expect(loaders.session).not.toHaveBeenCalled();

    await providers.session({
      root: "/home",
      identity: testPolicy.identity,
      signal: new AbortController().signal,
      writeStderr: () => undefined,
    });
    await providers.installation({
      home: "/home",
      getNpm: providers.npm,
      lockMetadata: (command) => ({ pid: 1, hostname: "h", startedAt: "t", command }),
    });
    expect(loaders.session).toHaveBeenCalledTimes(1);
    expect(loaders.installation).toHaveBeenCalledTimes(1);
    expect(loaders.npm).not.toHaveBeenCalled();
  });
});
