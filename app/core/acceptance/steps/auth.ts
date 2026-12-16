import { Given, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:http";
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

Then("os tokens armazenados não aparecem na saída", async function (this: CliWorld) {
  const tokens = JSON.parse(await readFile(join(this.cliHome, "auth", "tokens.json"), "utf8")) as {
    accessToken: string;
    refreshToken: string;
  };
  for (const token of [tokens.accessToken, tokens.refreshToken]) {
    assert.ok(token.length > 0);
    assert.ok(!this.last.stdout.includes(token));
    assert.ok(!this.last.stderr.includes(token));
  }
});

Then("o arquivo de tokens tem permissão 0600", async function (this: CliWorld) {
  assert.equal((await stat(join(this.cliHome, "auth", "tokens.json"))).mode & 0o777, 0o600);
});

Then("o token de acesso armazenado não está expirado", async function (this: CliWorld) {
  const tokens = JSON.parse(await readFile(join(this.cliHome, "auth", "tokens.json"), "utf8")) as {
    expiresAt: number;
  };
  assert.ok(tokens.expiresAt > Date.now());
});
