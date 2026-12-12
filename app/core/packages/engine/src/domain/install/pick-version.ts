import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import semver from "semver";

export interface PublishedVersion {
  readonly version: string;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

export type NpmViewVersions = PublishedVersion | readonly PublishedVersion[];

/** npm treats `*` as the latest tag, so expand it into a stable version range. */
export const npmViewSelector = (selector: string): string =>
  selector.trim() === "*" ? ">=0.0.0" : selector;

/** Select the greatest published version satisfying both requested and host SDK ranges. */
export const pickVersion = (
  published: NpmViewVersions,
  requestedRange: string,
  hostSdkVersion: string,
): Result<PublishedVersion, CliError> => {
  const versions = Array.isArray(published) ? published : [published];
  const compatible = versions
    .filter((item): item is PublishedVersion => typeof item === "object" && item !== null)
    .filter(({ version, peerDependencies }) => {
      const sdkRange = peerDependencies?.["@modular-cli/sdk"];
      return (
        semver.valid(version) !== null &&
        (semver.validRange(requestedRange) === null || semver.satisfies(version, requestedRange)) &&
        typeof sdkRange === "string" &&
        semver.satisfies(hostSdkVersion, sdkRange)
      );
    })
    .sort((a, b) => semver.rcompare(a.version, b.version));
  const selected = compatible[0];
  if (selected) return ok(selected);

  const newest = versions
    .filter((item): item is PublishedVersion => typeof item === "object" && item !== null)
    .filter(({ version }) => semver.valid(version) !== null)
    .sort((a, b) => semver.rcompare(a.version, b.version))
    .slice(0, 5)
    .map(
      ({ version, peerDependencies }) =>
        `${version} (SDK ${peerDependencies?.["@modular-cli/sdk"] ?? "não declarado"})`,
    )
    .join(", ");
  return err(
    cliError.conflict(
      "NO_COMPATIBLE_VERSION",
      "Nenhuma versão do addon é compatível com esta CLI.",
      {
        hint: newest || "O registry não publicou versões compatíveis.",
        details: { versions: newest },
      },
    ),
  );
};
