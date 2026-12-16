import semver from "semver";

export interface AddonSdkRequirement {
  readonly name: string;
  readonly sdkRange?: string;
}

export function incompatibleAddons(
  addons: readonly AddonSdkRequirement[],
  sdkVersion: string,
): readonly string[] {
  return addons
    .filter(
      ({ sdkRange }) =>
        sdkRange !== undefined &&
        semver.validRange(sdkRange) !== null &&
        !semver.satisfies(sdkVersion, sdkRange),
    )
    .map(({ name }) => name);
}
