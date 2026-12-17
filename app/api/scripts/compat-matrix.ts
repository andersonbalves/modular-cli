/**
 * Pure rules of the published compatibility matrix (REQ-TKIT-09). `contract-smoke.ts` does the I/O.
 */

export interface Pin {
  readonly name: string;
  /** An exact version: never a range, a tag or a workspace link. */
  readonly version: string;
  /** `dist.integrity` of the published tarball: the immutable identity of the artifact. */
  readonly integrity: string;
}

export interface Pair {
  readonly direction: string;
  /** Keys of `artifacts`. */
  readonly host: string;
  readonly addon: string;
}

export interface Matrix {
  readonly artifacts: Readonly<Record<string, Pin>>;
  readonly pairs: readonly Pair[];
  /** Host arguments that execute a command of the installed addon. */
  readonly probe: readonly string[];
  readonly unsupported: readonly { readonly artifact: string; readonly reason: string }[];
}

export type ArtifactStatus = "available" | "missing" | "mismatched" | "unreachable";
export type PairStatus = "passed" | "failed" | "incomplete";

/** The part of a registry packument the matrix reads. */
export interface Packument {
  readonly versions?: Readonly<Record<string, { readonly dist?: { readonly integrity?: string } }>>;
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

export const decodeMatrix = (input: unknown): Matrix => {
  const matrix = input as Matrix;
  for (const [key, pin] of Object.entries(matrix.artifacts)) {
    if (!pin.name || !EXACT_VERSION.test(pin.version) || !pin.integrity.startsWith("sha512-")) {
      throw new TypeError(`artifact ${key}: needs a name, an exact version and a sha512 integrity`);
    }
  }
  for (const pair of matrix.pairs) {
    for (const key of [pair.host, pair.addon]) {
      if (matrix.artifacts[key] === undefined) throw new TypeError(`unpinned artifact: ${key}`);
    }
  }
  return matrix;
};

/** `packument` is `undefined` when the registry could not be asked. */
export const judgeArtifact = (pin: Pin, packument: Packument | undefined): ArtifactStatus => {
  if (packument === undefined) return "unreachable";
  const release = packument.versions?.[pin.version];
  if (release === undefined) return "missing";
  return release.dist?.integrity === pin.integrity ? "available" : "mismatched";
};

/** `executed` is `undefined` when the pair did not run. */
export const judgePair = (
  pair: Pair,
  artifacts: Readonly<Record<string, ArtifactStatus>>,
  executed: boolean | undefined,
): PairStatus => {
  if (artifacts[pair.host] !== "available" || artifacts[pair.addon] !== "available") {
    return "incomplete";
  }
  if (executed === undefined) return "incomplete";
  return executed ? "passed" : "failed";
};

export const summarize = (
  artifacts: Readonly<Record<string, ArtifactStatus>>,
  pairs: readonly PairStatus[],
): PairStatus => {
  if (pairs.includes("failed")) return "failed";
  const complete =
    pairs.length > 0 &&
    pairs.every((status) => status === "passed") &&
    Object.values(artifacts).every((status) => status === "available");
  return complete ? "passed" : "incomplete";
};
