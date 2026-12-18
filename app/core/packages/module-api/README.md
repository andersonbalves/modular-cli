# @modular-cli/module-api

Contrato privilegiado dos módulos: estende o `AddonContext` do SDK com portas de leitura administrativa. Só tipos e uma constante; sem implementação.

**Dependências permitidas:** `@modular-cli/sdk` (verificado por `pnpm run boundaries`).

## Conteúdo

- `PolicyView`: a política vista pelos módulos (tetos, catálogo, registries confiáveis, flags).
- `AddonAdminPort`: lista de addons com tier, origem, permissões efetivas e estado; operações de escrita declaradas (respondem `INTERNAL/NOT_IMPLEMENTED` até `addon-lifecycle`).
- `SettingsAdminPort`: configurações da CLI e dos addons, com segredos mascarados (`MASKED_SECRET`).
- `ModuleContext`: `AddonContext` + `moduleId`, `policy`, `addons`, `settings`.
- `ModuleHeadlessContext`: `ModuleContext` + `ui` (spinner e progresso), o que um handler headless de módulo recebe.

## Comandos

A partir da raiz do projeto (`app/core`):

```sh
pnpm --filter @modular-cli/module-api run build
```
