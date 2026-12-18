# @modular-cli/sdk

Contrato público para addons do `modular-cli`: manifesto e `apiVersion`, contexto, portas, erros, envelope `--json` e helpers puros. Tudo aqui é determinístico e sem efeitos: o que toca o mundo externo chega ao addon por uma **porta** que a CLI implementa.

**Dependências permitidas:** nenhum pacote `@modular-cli` (verificado por `pnpm run boundaries`). Dependências de execução: `neverthrow`, `ts-pattern` e `@standard-schema/spec`.

## Entradas do pacote

| Importação | Conteúdo |
| :--- | :--- |
| `@modular-cli/sdk` | Contrato: manifesto, comandos, portas, `CliError`, códigos, envelope, helpers de modo de execução e `Result`/`match` reexportados |
| `@modular-cli/sdk/testing` | Fakes determinísticos das portas, `createTestContext`, `runCommand` e `verifyAddon` (nunca carregado pela CLI) |
| `@modular-cli/sdk/schemas/envelope.v1.json` | JSON Schema do envelope `--json` v1 |

`Result`, `ResultAsync`, `ok`, `err`, `safeTry`, `match` e `P` são reexportados de `neverthrow` e `ts-pattern`: importe-os do SDK, para que haja uma única instância em tempo de execução.

## Um addon completo

O manifesto é dado estático. Os handlers são carregados sob demanda (`loadHeadless`, `loadTui`), então importar o manifesto nunca executa código do addon.

`src/manifest.ts`

```ts
import { defineAddon, defineCommand, tuiWhenMissingArgs } from "@modular-cli/sdk";

/** One command with two lazy stages: a headless handler and a TUI view. */
export const greet = defineCommand({
  path: ["hello", "greet"],
  summary: "Cumprimenta uma pessoa pelo nome.",
  args: [{ name: "name", description: "Nome de quem será cumprimentado" }],
  examples: ["modular-cli hello greet Ana"],
  resolveMode: tuiWhenMissingArgs(["name"]),
  loadHeadless: () => import("./greet.headless.js"),
  loadTui: () => import("./greet.tui.js"),
});

export default defineAddon({
  id: "hello",
  name: "Hello",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon de exemplo que usa apenas o contrato público.",
  permissions: { auth: true },
  commands: [greet],
});
```

`src/greet.headless.ts`: o handler devolve `Result`/`ResultAsync` de `{ data, blocks? }`; falhas esperadas são valores (`CliError`), nunca exceções. `data` é o contrato para scripts (`--json`); `blocks` é a apresentação humana, desenhada pela CLI com o tema, `NO_COLOR` e a largura do terminal. O handler recebe um `HeadlessContext`, o `AddonContext` mais `ui`, para mostrar spinner ou progresso em stderr enquanto espera.

```ts
import type { CommandInput, HeadlessContext, HeadlessOutput } from "@modular-cli/sdk";

interface User {
  readonly name: string;
}

/** Looks the user up through the authenticated broker, inside a span that joins the command trace. */
export const execute = (input: CommandInput, context: HeadlessContext) => {
  const waiting = context.ui.spinner("Consultando o usuário…");
  return context.telemetry.span("hello.lookup", (span) =>
    context.auth
      .fetch("https://api.example.com/users/me")
      .map(async (response) => (await response.json()) as User)
      .map((user): HeadlessOutput => {
        waiting.stop();
        span.setAttribute("user", user.name);
        const greeting = `Olá, ${String(input.args["name"])}! Eu sou ${user.name}.`;
        return {
          data: { greeting },
          blocks: [{ kind: "status", level: "success", text: greeting }],
        };
      })
      .mapErr((error) => {
        waiting.fail();
        return error;
      }),
  );
};
```

Os blocos são `status`, `text`, `table`, `tree`, `keyValue`, `section`, `list` e `code` (`BLOCK_KINDS`). A CLI remove sequências de controle de todo texto, e um bloco fora do vocabulário falha com `INTERNAL/INVALID_ADDON_OUTPUT`. Um comando só com `loadTui` é interativo: fora de um terminal falha com `VALIDATION/TUI_REQUIRED`.

A tela interativa fica em `src/greet.tui.tsx` e usa o `@modular-cli/tui-components` (veja o README desse pacote).

## Testando sem a CLI

`createTestContext` entrega um `HeadlessContext` com todas as portas falsas e capturas em ordem de chamada (logs, eventos, spans, requisições e eventos de `ui`). `renderBlocks(blocks, { width })` devolve o texto que a CLI escreveria, sem cor, para snapshots. `runCommand` executa o `loadHeadless` e o handler como a CLI faria, inclusive a rede de segurança: um handler que lança vira `INTERNAL/UNEXPECTED_FAILURE`.

`test/addon.test.tsx`

```tsx
import {
  cliError,
  err,
  isCliError,
  resolveExecutionMode,
  validateManifest,
  type ExecutionEnv,
} from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { renderToString } from "@modular-cli/tui-components";
import { describe, expect, test } from "vitest";
import addon, { greet } from "../src/manifest.js";
import { View } from "../src/greet.tui.js";

const interactive: ExecutionEnv = {
  isTty: true,
  isCi: false,
  jsonOutput: false,
  forceNoTui: false,
  simulateTui: false,
};

describe("addon contract smoke", () => {
  test("the manifest validates and no loader runs", () => {
    expect(validateManifest(addon).isOk()).toBe(true);
  });

  test("resolveMode: TUI when the name is missing, headless otherwise and under --json", () => {
    const input = (name?: string) => ({ args: name === undefined ? {} : { name }, options: {} });
    expect(resolveExecutionMode(greet, input(), interactive)).toBe("tui");
    expect(resolveExecutionMode(greet, input("Ana"), interactive)).toBe("headless");
    expect(resolveExecutionMode(greet, input(), { ...interactive, jsonOutput: true })).toBe("headless");
  });

  test("headless handler, one span and one authenticated fetch stub", async () => {
    const context = createTestContext({
      addonId: "hello",
      http: () => Response.json({ name: "Beto" }),
    });
    const outcome = await runCommand(greet, context, { args: { name: "Ana" }, options: {} });
    expect(outcome._unsafeUnwrap().data).toEqual({ greeting: "Olá, Ana! Eu sou Beto." });
    expect(context.captures.requests.map((request) => request.url)).toEqual([
      "https://api.example.com/users/me",
    ]);
    expect(context.captures.spans.map((span) => [span.name, span.status])).toEqual([
      ["hello.lookup", "ok"],
    ]);
  });

  test("without a session the command fails with AUTH/NO_SESSION", async () => {
    const outcome = await runCommand(greet, createTestContext({ session: null }), {
      args: { name: "Ana" },
      options: {},
    });
    expect(outcome._unsafeUnwrapErr().code).toBe("NO_SESSION");
  });

  test("the TUI view renders to text with renderToString", () => {
    const text = renderToString(
      <View input={{ args: {}, options: {} }} context={createTestContext()} onExit={() => undefined} />,
      { colorEnabled: false },
    );
    expect(text).toContain("Qual é o seu nome?");
    expect(text).toContain("ℹ Info:");
  });

  test("errors are plain data that every copy of the SDK recognizes", () => {
    expect(isCliError(cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada."))).toBe(true);
    expect(err(cliError.cancelled()).isErr()).toBe(true);
  });
});
```

Padrões do `createTestContext`: `addonId` `test-addon`, `trustTier` `official`, sessão autenticada (`test-user`), `cwd` `/workspace`, apenas as variáveis de `env` informadas (todas concedidas) e nenhuma resposta HTTP: sem `http`, `auth.fetch` falha com `NETWORK/REQUEST_FAILED` e nenhuma requisição real é feita. Opções: `session: null`, `grantedPermissions: { auth: false }`, `scopes`, `http`, `clock`.

## Conformidade com `verifyAddon`

`verifyAddon({ manifest, fixtures, supportedApiVersions })` roda o addon como a CLI o veria, sem TTY, credenciais ou rede, e devolve um relatório por verificação. Ele executa os handlers e as telas do próprio addon: use-o na suíte de testes dele.

```ts
import { verifyAddon } from "@modular-cli/sdk/testing";
import { render } from "ink-testing-library";
import { createElement } from "react";
import manifest from "../src/index.js";

const report = await verifyAddon({
  manifest,
  fixtures: [
    { command: "hello say", input: { args: { name: "Ana" }, options: {} }, expect: { ok: true } },
    {
      command: "hello ask",
      expect: { ok: false, category: "VALIDATION", code: "NAME_REQUIRED" },
      renderView: (View, props) => render(createElement(View as never, props as never)).unmount(),
    },
  ],
});
expect(report.checks.filter((check) => check.status === "failed")).toEqual([]);
```

| Verificação | Passa quando | Evidência exigida |
| :--- | :--- | :--- |
| `manifest` | o SDK aceita o manifesto (senão, o achado traz o código do SDK) | o manifesto |
| `api-version` | `apiVersion` está em `supportedApiVersions` (padrão: as do SDK) | o manifesto |
| `lazy-loading` | os loaders devolvem promises e a tela só é carregada para ser exibida | algum fixture executado |
| `headless` | cada resultado é o declarado em `expect`, sem `UNEXPECTED_FAILURE` nem estouro de `timeoutMs` (padrão 5000) | um `expect` por comando |
| `serialization` | o envelope `--json` lido de volta é igual ao resultado lógico | algum `expect` executado |
| `errors` | as falhas são `CliError` válidos | ao menos um `expect` de falha |
| `cancellation` | com `context.signal` abortado e `auth.fetch` cancelado, o comando termina em `CANCELLED` | um fixture `cancel: true`, se o addon pede `permissions.auth` |
| `views` | o `loadTui` traz `View` e o `renderView` não lança | um `renderView` por comando com `loadTui` |

Uma tela que usa `useKeybindings` ou o tema precisa ser desenhada pelo `renderView` dentro de
`KeymapProvider` e `ThemeProvider` (`@modular-cli/tui-components`), como faz o host.

Cada verificação termina em `passed`, `failed`, `missing` (faltou evidência) ou `not-applicable`; `report.passed` só é verdadeiro sem `failed` e sem `missing`. Os achados levam código e caminho do comando, nunca o valor lançado. Limite conhecido: um `import` estático de tela no módulo do manifesto acontece antes da verificação e não é detectado.

## Erros

`CliError` é um registro imutável (sem classe, sem `instanceof`), reconhecido por `isCliError` mesmo entre cópias do SDK. O `code` (`UPPER_SNAKE_CASE`) é o identificador estável e faz parte do contrato; `message` e `hint` são PT-BR e podem mudar em qualquer versão: ramifique por `code` e por código de saída, nunca pelo texto.

| Categoria | Código de saída | Fábrica |
| :--- | :--- | :--- |
| `INTERNAL` | 1 (nunca recuperável) | `cliError.internal` |
| `VALIDATION` | 2 | `cliError.validation` |
| `AUTH` | 3 | `cliError.auth` |
| `NOT_FOUND` | 4 | `cliError.notFound` |
| `CONFLICT` | 5 | `cliError.conflict` |
| `NETWORK` | 6 | `cliError.network` |
| `CANCELLED` | 130 | `cliError.cancelled` |

Sucesso é código de saída 0. O catálogo dos códigos do SDK está em `ERROR_CATALOG`; `sdkErrors` constrói cada um.

## Envelope `--json`

Com `--json`, a saída padrão é exatamente um documento. `toEnvelope(resultado, fonte)` e `exitCodeOfOutcome(resultado)` são funções puras; `cause`, pilhas e `recoverable` nunca são serializados, e `details` só mantém textos, números e booleanos.

```json
{ "schemaVersion": 1, "ok": true, "data": {} }
{ "schemaVersion": 1, "ok": false, "error": { "category": "NOT_FOUND", "code": "SKILL_NOT_FOUND", "message": "…", "source": "skills" } }
```

## Regras do contrato

- **Namespace:** a primeira palavra de cada comando é um grupo governado (`install`, `list`, `init`, `uninstall`, `update`) ou o `commandPrefix` do addon (por padrão, o `id`). Raízes reservadas: `config`, `addon`, `self`, `login`, `logout`, `auth`, `help`, `version`.
- **Permissões:** `permissions.auth` e `permissions.env` são pedidos; o que vale é o que a CLI concedeu (`GrantedPermissions`). O addon nunca declara o próprio nível de confiança.
- **Modo de execução:** `resolveMode` com `tuiWhenMissingArgs`, `tuiWhenFlag` ou `tuiWhenInteractive`; a TUI nunca abre com `--json`, `--no-tui`, sem TTY ou em CI.
- **Versionamento:** tudo o que o pacote exporta, os códigos de erro, a tabela de códigos de saída e o schema do envelope seguem semver. `apiVersion` começa em `1`.

## Comandos

A partir da raiz do projeto:

```sh
pnpm --filter @modular-cli/sdk run build
pnpm run test                      # inclui o snapshot da superfície pública
pnpm run contract-smoke            # após `task dev:sync-api`: instala os pacotes -dev e compila o addon acima
```

O snapshot de superfície (`test/__surface__/`) falha quando qualquer export público muda; atualize-o com `vitest -u` no mesmo commit da mudança de contrato.
