import { isAbsolute, join, resolve } from "node:path";

/** Every location the host reads or writes under the CLI home (REQ-HOME-02). */
export interface HomePaths {
  readonly root: string;
  /** Owned by the user; the host only reads it. */
  readonly configFile: string;
  readonly stateDir: string;
  readonly addonsStateFile: string;
  /** CLI version whose addon SDK compatibility was already checked (REQ-UPD-05). */
  readonly cliVersionMarker: string;
  readonly secretsFile: string;
  readonly addonsDir: string;
  /** Pointer file naming the active addon home generation. */
  readonly currentPointer: string;
  readonly generationsDir: string;
  readonly manifestCache: string;
  readonly authDir: string;
  readonly locksDir: string;
  readonly outboxDir: string;
}

export interface HomeLocationInput {
  /** Value of `MODULAR_CLI_HOME`, when set. */
  readonly envHome: string | undefined;
  readonly cwd: string;
  /** The user's home directory. */
  readonly userHome: string;
}

export const DEFAULT_HOME_DIRECTORY = ".modular-cli";

/** `MODULAR_CLI_HOME` (relative to the current directory) or `~/.modular-cli` (REQ-HOME-01). */
export const resolveHomeRoot = ({ envHome, cwd, userHome }: HomeLocationInput): string => {
  if (envHome === undefined || envHome.trim() === "") return join(userHome, DEFAULT_HOME_DIRECTORY);
  return isAbsolute(envHome) ? resolve(envHome) : resolve(cwd, envHome);
};

export const homePathsOf = (root: string): HomePaths => ({
  root,
  configFile: join(root, "config.yaml"),
  stateDir: join(root, "state"),
  addonsStateFile: join(root, "state", "addons.json"),
  cliVersionMarker: join(root, "state", "checked-cli-version"),
  secretsFile: join(root, "state", "secrets.json"),
  addonsDir: join(root, "addons"),
  currentPointer: join(root, "addons", "current"),
  generationsDir: join(root, "addons", "generations"),
  manifestCache: join(root, "addons", "manifest-cache.json"),
  authDir: join(root, "auth"),
  locksDir: join(root, "locks"),
  outboxDir: join(root, "outbox"),
});

/** Directories created on first use. `config.yaml` is never created. */
export const directoriesToEnsure = (paths: HomePaths): readonly string[] => [
  paths.root,
  paths.stateDir,
  paths.addonsDir,
  paths.authDir,
  paths.locksDir,
  paths.outboxDir,
];

export const resolveHomePaths = (input: HomeLocationInput): HomePaths =>
  homePathsOf(resolveHomeRoot(input));
