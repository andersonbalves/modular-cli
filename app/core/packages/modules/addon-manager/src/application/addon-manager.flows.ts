import type { ModuleContext, ModuleHeadlessContext } from "@modular-cli/module-api";
import {
  cliError,
  errAsync,
  ok,
  okAsync,
  type Block,
  type CliError,
  type HeadlessOutput,
  type ResultAsync,
} from "@modular-cli/sdk";
import {
  buildAddonListEntries,
  describePermissions,
  toAddonListJson,
  toAddonListTable,
} from "../domain/list-view.js";
import { parseInstallSpec } from "../domain/install-spec.js";
import { planAddonScaffold } from "../domain/scaffold/plan-scaffold.js";

const parseCsvOption = (raw: unknown): readonly string[] => {
  if (typeof raw !== "string" || raw.trim() === "") return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
};

/** Names the executables a community addon declared and did not receive, so `--trust` alone never looks complete. */
const notGrantedBlocks = (view: {
  readonly trustTier: string;
  readonly declared: { readonly spawn?: readonly string[] };
  readonly effective: { readonly spawn: readonly string[] };
}): Block[] => {
  const missing = (view.declared.spawn ?? []).filter(
    (name) => !view.effective.spawn.includes(name),
  );
  if (view.trustTier !== "community" || missing.length === 0) return [];
  return [
    {
      kind: "status",
      level: "warning",
      text: `Executáveis não concedidos: ${missing.join(", ")}. Use --grant-spawn para permitir.`,
    },
  ];
};

export const runInstallFlow = (
  context: ModuleHeadlessContext,
  input: {
    readonly spec: string;
    readonly registry?: string;
    readonly trust?: boolean;
    readonly grantEnv?: readonly string[];
    readonly grantSpawn?: readonly string[];
  },
): ResultAsync<HeadlessOutput, CliError> => {
  const parsed = parseInstallSpec(input.spec);
  if (parsed.isErr()) return errAsync(parsed.error);

  // The download and the commit are the waits worth showing (REQ-PRES-06).
  const spinner = context.ui.spinner(`Instalando ${input.spec}…`);
  return context.addons
    .prepareInstall({
      spec: input.spec,
      ...(input.registry === undefined ? {} : { registry: input.registry }),
    })
    .andThen((prepared) => {
      const preview = prepared.previews[0];
      return context.addons
        .commit(prepared, {
          ...(input.trust === undefined ? {} : { trust: input.trust }),
          ...(input.grantEnv === undefined ? {} : { grantEnv: input.grantEnv }),
          ...(input.grantSpawn === undefined ? {} : { grantSpawn: input.grantSpawn }),
        })
        .map((installed): HeadlessOutput => {
          const view = installed[0]!;
          spinner.stop();
          return {
            blocks: [
              {
                kind: "status",
                level: "success",
                text: `Addon ${view.packageName}@${view.version} instalado (${view.trustTier}).`,
              },
              ...notGrantedBlocks(view),
            ],
            data: {
              packageName: view.packageName,
              version: view.version,
              trustTier: view.trustTier,
              origin: view.origin,
              ...(view.source === undefined ? {} : { source: view.source }),
              effective: {
                auth: view.effective.auth,
                env: [...view.effective.env],
                spawn: [...view.effective.spawn],
              },
              ...(preview === undefined
                ? {}
                : {
                    preview: {
                      trustTier: preview.trustTier,
                      origin: preview.origin,
                      declared: {
                        auth: preview.declared.auth ?? false,
                        env: [...(preview.declared.env ?? [])],
                        spawn: [...(preview.declared.spawn ?? [])],
                      },
                      effective: {
                        auth: preview.effective.auth,
                        env: [...preview.effective.env],
                        spawn: [...preview.effective.spawn],
                      },
                    },
                  }),
            },
          };
        });
    })
    .mapErr((error) => {
      spinner.fail();
      return error;
    });
};

export const runUpdateFlow = (
  context: ModuleHeadlessContext,
  input: {
    readonly packageName?: string;
    readonly registry?: string;
    readonly trust?: boolean;
    readonly grantEnv?: readonly string[];
    readonly grantSpawn?: readonly string[];
  },
): ResultAsync<HeadlessOutput, CliError> => {
  const spinner = context.ui.spinner("Procurando atualizações…");
  return context.addons
    .prepareUpdate(input.packageName, {
      ...(input.registry === undefined ? {} : { registry: input.registry }),
    })
    .andThen((prepared) => {
      if (prepared === null) {
        spinner.stop();
        return okAsync<HeadlessOutput, CliError>({
          blocks: [{ kind: "status", level: "info", text: "Nenhuma atualização disponível." }],
          data: { updated: [] },
        });
      }
      return context.addons
        .commit(prepared, {
          ...(input.trust === undefined ? {} : { trust: input.trust }),
          ...(input.grantEnv === undefined ? {} : { grantEnv: input.grantEnv }),
          ...(input.grantSpawn === undefined ? {} : { grantSpawn: input.grantSpawn }),
        })
        .map((updated): HeadlessOutput => {
          spinner.stop();
          return {
            blocks: [
              {
                kind: "status",
                level: "success",
                text: `${updated.length} addon(s) atualizado(s).`,
              },
            ],
            data: {
              updated: updated.map((v) => ({
                packageName: v.packageName,
                version: v.version,
                trustTier: v.trustTier,
              })),
              previews: prepared.previews.map((preview) => ({
                packageName: preview.packageName,
                version: preview.version,
                trustTier: preview.trustTier,
                origin: preview.origin,
                declared: {
                  auth: preview.declared.auth ?? false,
                  env: [...(preview.declared.env ?? [])],
                  spawn: [...(preview.declared.spawn ?? [])],
                },
                effective: {
                  auth: preview.effective.auth,
                  env: [...preview.effective.env],
                  spawn: [...preview.effective.spawn],
                },
              })),
            },
          };
        });
    })
    .mapErr((error) => {
      spinner.fail();
      return error;
    });
};

export const runUninstallFlow = (
  context: ModuleContext,
  packageName: string,
): ResultAsync<HeadlessOutput, CliError> =>
  context.addons.uninstall(packageName).map((): HeadlessOutput => ({
    blocks: [{ kind: "status", level: "success", text: `Addon ${packageName} removido.` }],
    data: { packageName, removed: true },
  }));

export const runRollbackFlow = (context: ModuleContext): ResultAsync<HeadlessOutput, CliError> =>
  context.addons.rollback().map(({ generation }): HeadlessOutput => ({
    blocks: [
      {
        kind: "status",
        level: "success",
        text: `Addon home restaurado para a geração ${generation}.`,
      },
    ],
    data: { generation },
  }));

export const runListFlow = (context: ModuleContext): ResultAsync<HeadlessOutput, CliError> => {
  const listed = context.addons.list();
  if (listed.isErr()) return errAsync(listed.error);
  const rows = buildAddonListEntries(context.policy, listed.value);
  return okAsync({
    data: toAddonListJson(rows),
    blocks:
      rows.length === 0
        ? [{ kind: "status", level: "info", text: "Nenhum addon instalado." }]
        : [toAddonListTable(rows)],
  });
};

export const runSetEnabledFlow = (
  context: ModuleContext,
  packageName: string,
  enabled: boolean,
): ResultAsync<HeadlessOutput, CliError> =>
  context.addons.setEnabled(packageName, enabled).map((): HeadlessOutput => ({
    blocks: [
      {
        kind: "status",
        level: "success",
        text: enabled ? `Addon ${packageName} habilitado.` : `Addon ${packageName} desabilitado.`,
      },
    ],
    data: { packageName, enabled },
  }));

export const runPermissionsFlow = (
  context: ModuleContext,
  input: {
    readonly packageName: string;
    readonly grantEnv?: string;
    readonly revokeEnv?: string;
    readonly grantSpawn?: string;
    readonly revokeSpawn?: string;
  },
): ResultAsync<HeadlessOutput, CliError> => {
  const listed = context.addons.list();
  if (listed.isErr()) return errAsync(listed.error);
  const target = listed.value.find((v) => v.packageName === input.packageName);
  if (target === undefined) {
    return errAsync(
      cliError.notFound("ADDON_NOT_INSTALLED", `O addon ${input.packageName} não está instalado.`, {
        details: { package: input.packageName },
      }),
    );
  }

  const toGrant = parseCsvOption(input.grantEnv);
  const toRevoke = new Set(parseCsvOption(input.revokeEnv));
  const spawnToGrant = parseCsvOption(input.grantSpawn);
  const spawnToRevoke = new Set(parseCsvOption(input.revokeSpawn));
  const currentGranted = target.granted?.env ?? target.effective.env;
  const currentSpawn = target.granted?.spawn ?? target.effective.spawn;

  if (
    toGrant.length > 0 ||
    toRevoke.size > 0 ||
    spawnToGrant.length > 0 ||
    spawnToRevoke.size > 0
  ) {
    const nextEnv = [...new Set([...currentGranted.filter((e) => !toRevoke.has(e)), ...toGrant])];
    const nextSpawn = [
      ...new Set([...currentSpawn.filter((e) => !spawnToRevoke.has(e)), ...spawnToGrant]),
    ];
    return context.addons
      .setGrants(input.packageName, { env: nextEnv, spawn: nextSpawn })
      .map((): HeadlessOutput => ({
        blocks: [
          {
            kind: "status",
            level: "success",
            text: `Permissões de ${input.packageName} atualizadas.`,
          },
        ],
        data: {
          packageName: input.packageName,
          grantedEnv: nextEnv,
          grantedSpawn: nextSpawn,
        },
      }));
  }

  const ceiling =
    target.trustTier === "community"
      ? context.policy.communityCeiling
      : (context.policy.catalog.find((c) => c.packageName === target.packageName)?.ceiling ?? {
          auth: false,
          env: [],
          spawn: [],
        });

  return okAsync({
    blocks: [
      { kind: "text", text: `Permissões de ${target.packageName} (${target.trustTier}).` },
      {
        kind: "keyValue",
        entries: [
          {
            key: "Declaradas",
            value: describePermissions(
              target.declared.auth ?? false,
              target.declared.env ?? [],
              target.declared.spawn ?? [],
            ),
          },
          { key: "Limite", value: describePermissions(ceiling.auth, ceiling.env, ceiling.spawn) },
          {
            key: "Concedidas",
            value: describePermissions(undefined, currentGranted, currentSpawn),
          },
          {
            key: "Efetivas",
            value: describePermissions(
              target.effective.auth,
              target.effective.env,
              target.effective.spawn,
            ),
          },
        ],
      },
    ],
    data: {
      packageName: target.packageName,
      trustTier: target.trustTier,
      declared: {
        auth: target.declared.auth ?? false,
        env: [...(target.declared.env ?? [])],
        spawn: [...(target.declared.spawn ?? [])],
      },
      ceiling: { auth: ceiling.auth, env: [...ceiling.env], spawn: [...ceiling.spawn] },
      granted: { env: [...currentGranted], spawn: [...currentSpawn] },
      effective: {
        auth: target.effective.auth,
        env: [...target.effective.env],
        spawn: [...target.effective.spawn],
      },
    },
  });
};

export const runInitAddonFlow = (
  context: ModuleContext,
  input: {
    readonly directory: string;
    readonly id: string;
    readonly packageName: string;
    readonly description: string;
    readonly commandPrefix: string;
    readonly hostSdkVersion?: string;
  },
): ResultAsync<HeadlessOutput, CliError> => {
  const planned = planAddonScaffold({
    id: input.id,
    packageName: input.packageName,
    description: input.description,
    commandPrefix: input.commandPrefix,
    hostSdkVersion: input.hostSdkVersion ?? context.hostSdkVersion ?? "0.1.0",
  });
  if (planned.isErr()) return errAsync(planned.error);

  return context.scaffold.writeProject(input.directory, planned.value).map((): HeadlessOutput => ({
    blocks: [
      { kind: "status", level: "success", text: `Projeto de addon criado em ${input.directory}.` },
      { kind: "list", items: planned.value.map((f) => f.path) },
    ],
    data: {
      directory: input.directory,
      id: input.id,
      packageName: input.packageName,
      commandPrefix: input.commandPrefix,
      files: planned.value.map((f) => f.path),
    },
  }));
};

export { ok, parseCsvOption };
