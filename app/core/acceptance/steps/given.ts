import { Given } from "@cucumber/cucumber";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createServer } from "node:http";
import { makeHome } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

const updateTokens = async (world: CliWorld, update: (tokens: Record<string, unknown>) => void) => {
  const file = join(world.cliHome, "auth", "tokens.json");
  const tokens = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  update(tokens);
  await writeFile(file, JSON.stringify(tokens));
};

Given("que o token de acesso armazenado está expirado", async function (this: CliWorld) {
  await updateTokens(this, (tokens) => {
    tokens["expiresAt"] = 0;
  });
});

Given("o token de renovação armazenado é inválido", async function (this: CliWorld) {
  await updateTokens(this, (tokens) => {
    tokens["refreshToken"] = "invalid-refresh-token";
  });
});

Given(
  "um provedor de identidade de teste com comportamento {string}",
  async function (this: CliWorld, behavior: string) {
    const server = createServer((request, response) => {
      const url = new URL(
        request.url ?? "/",
        `http://127.0.0.1:${(server.address() as { port: number }).port}`,
      );
      if (url.pathname === "/.well-known/openid-configuration") {
        response.writeHead(200, { "content-type": "application/json" }).end(
          JSON.stringify({
            authorization_endpoint: `${url.origin}/authorize`,
            token_endpoint: `${url.origin}/token`,
          }),
        );
      } else if (url.pathname === "/authorize" && behavior === "estado incorreto") {
        const callback = new URL(url.searchParams.get("redirect_uri") ?? "");
        callback.searchParams.set("code", "test-code");
        callback.searchParams.set("state", "incorrect-state");
        response.writeHead(302, { location: callback.href }).end();
      } else {
        response.writeHead(200).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    this.identityServer = server;
    this.env["ACCEPTANCE_IDENTITY_ISSUER"] =
      `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  },
);

Given("um diretório da CLI com os addons de fixture instalados", async function (this: CliWorld) {
  this.home = await makeHome(true);
  this.env["MODULAR_CLI_HOME"] = this.home;
});

Given("um diretório da CLI vazio", async function (this: CliWorld) {
  this.home = await makeHome(false);
  this.env["MODULAR_CLI_HOME"] = this.home;
});

Given(
  "a variável de ambiente {string} com o valor {string}",
  function (this: CliWorld, name: string, value: string) {
    this.env[name] = value;
  },
);

Given(
  "o arquivo {string} do diretório da CLI com o conteúdo:",
  async function (this: CliWorld, relative: string, content: string) {
    const target = join(this.cliHome, relative);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  },
);

Given(
  "o arquivo {string} do diretório da CLI com permissão {string}",
  async function (this: CliWorld, relative: string, mode: string) {
    await chmod(join(this.cliHome, relative), parseInt(mode, 8));
  },
);

Given("o diretório da CLI não é gravável", async function (this: CliWorld) {
  await chmod(this.cliHome, 0o500);
});

const CACHE = "addons/manifest-cache.json";

const editCache = async (world: CliWorld, edit: (text: string) => string): Promise<void> => {
  const file = join(world.cliHome, CACHE);
  await writeFile(file, edit(await readFile(file, "utf8")));
};

Given("o cache de manifestos já foi construído", async function (this: CliWorld) {
  const { startCli } = await import("./support/harness.ts");
  const first = await startCli(["--version"], this.env).finished;
  if (first.code !== 0) throw new Error(`a primeira execução falhou:\n${first.stderr}`);
});

Given(
  "o cache de manifestos anuncia {string} no lugar de {string}",
  async function (this: CliWorld, announced: string, real: string) {
    await editCache(this, (text) => {
      const [fromLeaf, fromGroup] = [real.split(" ").at(-1)!, announced.split(" ").at(-1)!];
      return text.replaceAll(`"${fromLeaf}"`, `"${fromGroup}"`);
    });
  },
);

Given("o cache de manifestos foi gravado por outra versão da CLI", async function (this: CliWorld) {
  await editCache(this, (text) => text.replace(/"cliVersion": ?"[^"]*"/, '"cliVersion":"0.0.1"'));
});

Given(
  "o marcador de script {string} apontando para {string} no diretório da CLI",
  function (this: CliWorld, envName: string, relative: string) {
    this.env[envName] = join(this.cliHome, relative);
  },
);
