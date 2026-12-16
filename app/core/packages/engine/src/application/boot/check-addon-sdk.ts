import { join } from "node:path";
import { incompatibleAddons } from "../../domain/self/addon-compatibility.js";
import type { InstalledPackage } from "../../domain/discovery/reconcile-installed.js";
import { warning, type HostWarning } from "../../domain/home/warnings.js";
import type { CliHomePort } from "../../ports.js";

/** The SDK range an addon declares as a peer dependency, when its `package.json` is readable. */
const declaredSdkRange = async (
  home: CliHomePort,
  packageDirectory: string,
): Promise<string | undefined> => {
  const text = await home.readText(join(packageDirectory, "package.json")).match(
    (value) => value,
    () => undefined,
  );
  if (text === undefined) return undefined;
  try {
    const json = JSON.parse(text) as { peerDependencies?: Record<string, unknown> };
    const range = json.peerDependencies?.["@modular-cli/sdk"];
    return typeof range === "string" ? range : undefined;
  } catch {
    return undefined;
  }
};

/**
 * REQ-UPD-05: on the first run of a CLI version, warns about installed addons whose declared SDK
 * range excludes the host SDK. The version is recorded afterwards, so later runs stay silent.
 * The caller skips this while an addon journal is pending.
 */
export const checkAddonSdkCompatibility = async (
  home: CliHomePort,
  input: {
    readonly installed: readonly InstalledPackage[];
    readonly cliVersion: string;
    readonly sdkVersion: string;
    readonly markerPath: string;
  },
): Promise<readonly HostWarning[]> => {
  const checked = await home.readText(input.markerPath).match(
    (value) => value,
    () => undefined,
  );
  if (checked !== undefined && checked.trim() === input.cliVersion) return [];

  const requirements = await Promise.all(
    input.installed.map(async (item) => {
      const sdkRange = await declaredSdkRange(home, item.directory);
      return sdkRange === undefined
        ? { name: item.packageName }
        : { name: item.packageName, sdkRange };
    }),
  );
  const warnings = incompatibleAddons(requirements, input.sdkVersion).map((name) =>
    warning(
      "ADDON_SDK_INCOMPATIBLE",
      `O addon ${name} não é compatível com esta versão da CLI (SDK ${input.sdkVersion}). Execute \`modular-cli addon update\` para corrigir.`,
    ),
  );
  // A failed write only means the warning repeats on the next run.
  await home.writeAtomic(input.markerPath, `${input.cliVersion}\n`);
  return warnings;
};
