import { keyOf, sameKey } from "../discovery/cache-entry.js";
import { decodeConfig } from "../home/decode-config.js";
import { isCommitJournalShape } from "../home/journal-shape.js";
import { registryConfigOf } from "./registry-config.js";
import { assessHome, type AssessedHome, type DiagnosticSnapshot } from "./snapshot.js";

export type CheckName =
  | "runtime"
  | "home"
  | "config"
  | "state"
  | "addons"
  | "cache"
  | "registry"
  | "registry-reachability"
  | "recovery";

/** `unavailable`: there is no evidence either way; it is never reported as healthy. */
export type CheckStatus = "ok" | "warning" | "error" | "unavailable";

export interface Finding {
  readonly check: CheckName;
  readonly status: CheckStatus;
  readonly code: string;
  readonly message: string;
  readonly nextStep?: string;
}

const found = (
  check: CheckName,
  status: CheckStatus,
  code: string,
  message: string,
  nextStep?: string,
): Finding => ({
  check,
  status,
  code,
  message,
  ...(nextStep === undefined ? {} : { nextStep }),
});

const changed = (check: CheckName): Finding =>
  found(
    check,
    "unavailable",
    "SNAPSHOT_CHANGED",
    "Os arquivos mudaram durante a leitura.",
    "Execute o diagnóstico novamente.",
  );

const absentHome = (check: CheckName): Finding =>
  found(check, "unavailable", "HOME_ABSENT", "O diretório da CLI ainda não existe.");

const configFinding = ({ files }: DiagnosticSnapshot): Finding => {
  if (files.config === undefined) {
    return found("config", "ok", "CONFIG_DEFAULT", "Sem config.yaml; valem os padrões.");
  }
  // The decoder's messages quote the file, so only their presence is reported.
  return decodeConfig(files.config, "config.yaml").warnings.length === 0
    ? found("config", "ok", "CONFIG_VALID", "config.yaml válido.")
    : found(
        "config",
        "warning",
        "CONFIG_INVALID",
        "config.yaml tem entradas inválidas.",
        "Revise o arquivo ou execute modular-cli config reset.",
      );
};

const stateFinding = (snapshot: DiagnosticSnapshot, home: AssessedHome): Finding => {
  if (!snapshot.homeExists) return absentHome("state");
  const invalid = home.state.warnings.some((entry) => entry.code !== "STATE_SELECTOR_MISSING");
  return invalid
    ? found(
        "state",
        "warning",
        "STATE_INVALID",
        "state/addons.json tem dados inválidos, que são ignorados.",
        "Reinstale os addons afetados.",
      )
    : found("state", "ok", "STATE_VALID", "Estado dos addons legível.");
};

const addonsFinding = (snapshot: DiagnosticSnapshot, home: AssessedHome): Finding => {
  if (!snapshot.homeExists) return absentHome("addons");
  if (snapshot.changed) return changed("addons");
  switch (home.addons.kind) {
    case "none":
      return found("addons", "ok", "ADDONS_NONE", "Nenhum addon instalado.");
    case "invalid-pointer":
      return found(
        "addons",
        "error",
        "ADDON_POINTER_INVALID",
        "addons/current não nomeia uma geração válida.",
        "Execute modular-cli addon rollback.",
      );
    case "unreadable":
      return found(
        "addons",
        "error",
        "ADDON_HOME_UNREADABLE",
        "package.json ou package-lock.json da geração ativa está ausente ou inválido.",
        "Execute modular-cli addon rollback.",
      );
    case "read": {
      const disabled = home.addons.installed.filter((addon) => !addon.enabled).length;
      return found(
        "addons",
        "ok",
        "ADDONS_READ",
        `${home.addons.installed.length} addon(s) instalado(s), ${disabled} desabilitado(s).`,
      );
    }
  }
};

const cacheFinding = (snapshot: DiagnosticSnapshot, home: AssessedHome): Finding => {
  if (!snapshot.homeExists) return absentHome("cache");
  if (snapshot.changed) return changed("cache");
  const rebuild = "Execute modular-cli addon list para reconstruir o cache.";
  const installed = home.addons.kind === "read" ? home.addons.installed : [];
  const { cache } = home;
  if (cache.kind === "corrupt") {
    return found("cache", "error", "CACHE_CORRUPT", "O cache de manifestos é inválido.", rebuild);
  }
  if (cache.kind === "absent") {
    return installed.length === 0
      ? found("cache", "unavailable", "CACHE_ABSENT", "Não há cache de manifestos local.")
      : found("cache", "warning", "CACHE_STALE", "Os addons instalados não têm cache.", rebuild);
  }
  const entries = installed.map((addon) => ({
    entry: cache.cache.entries[addon.packageName],
    key: keyOf(addon),
  }));
  const stale =
    cache.cache.cliVersion !== snapshot.runtime.cliVersion ||
    entries.some(({ entry, key }) => entry === undefined || !sameKey(entry.key, key));
  if (installed.length > 0 && stale) {
    return found("cache", "warning", "CACHE_STALE", "O cache está desatualizado.", rebuild);
  }
  return entries.some(({ entry }) => entry?.status === "invalid")
    ? found(
        "cache",
        "warning",
        "CACHE_INVALID_ENTRY",
        "Há addons com manifesto inválido.",
        "Atualize ou reinstale os addons afetados.",
      )
    : found("cache", "ok", "CACHE_CURRENT", "Cache de manifestos atual.");
};

const registryFinding = ({ globalNpmrc, npmrc, envRegistries }: DiagnosticSnapshot): Finding => {
  const { registries, invalid } = registryConfigOf([globalNpmrc, npmrc], envRegistries);
  if (invalid) {
    return found(
      "registry",
      "warning",
      "REGISTRY_INVALID",
      "Há uma URL de registry inválida na configuração do npm.",
      "Corrija o .npmrc ou a variável npm_config_registry.",
    );
  }
  const listed = registries.map(({ scope, host }) => `${scope}: ${host}`).join("; ");
  return found("registry", "ok", "REGISTRY_CONFIGURED", `Registry configurado (${listed}).`);
};

const isJournal = (text: string): boolean => {
  try {
    return isCommitJournalShape(JSON.parse(text));
  } catch {
    return false;
  }
};

const recoveryFinding = (snapshot: DiagnosticSnapshot): Finding => {
  if (snapshot.changed) return changed("recovery");
  const { journal } = snapshot.files;
  if (journal === undefined) {
    return found("recovery", "ok", "NO_PENDING_RECOVERY", "Nenhuma recuperação pendente.");
  }
  return isJournal(journal)
    ? found(
        "recovery",
        "error",
        "JOURNAL_PENDING",
        "Uma operação de addons foi interrompida.",
        "Execute modular-cli addon rollback ou addon install.",
      )
    : found(
        "recovery",
        "error",
        "JOURNAL_CORRUPT",
        "O journal de addons está corrompido.",
        "Inspecione locks/addons.journal antes de removê-lo.",
      );
};

/** The health report, always in the same order (REQ-DIAG-01). Messages never quote file content. */
export const projectHealth = (snapshot: DiagnosticSnapshot): readonly Finding[] => {
  const home = assessHome(snapshot);
  const { cliVersion, sdkVersion, nodeVersion, platform } = snapshot.runtime;
  return [
    found(
      "runtime",
      "ok",
      "RUNTIME",
      `CLI ${cliVersion}, SDK ${sdkVersion}, Node.js ${nodeVersion} (${platform}).`,
    ),
    snapshot.homeExists
      ? found("home", "ok", "HOME_PRESENT", `Diretório da CLI em ${snapshot.homePath}.`)
      : absentHome("home"),
    configFinding(snapshot),
    stateFinding(snapshot, home),
    addonsFinding(snapshot, home),
    cacheFinding(snapshot, home),
    registryFinding(snapshot),
    found(
      "registry-reachability",
      "unavailable",
      "REGISTRY_NOT_PROBED",
      "O diagnóstico não acessa a rede.",
    ),
    recoveryFinding(snapshot),
  ];
};
