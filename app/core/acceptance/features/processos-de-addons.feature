# language: pt
Funcionalidade: Processos iniciados por addons
  Para que um addon só execute o que a pessoa concedeu
  Como pessoa que usa a CLI
  Quero que os processos de um addon passem pela porta e terminem com o comando

  @REQ-PORT-11
  Cenário: Um executável concedido roda e devolve a saída
    Dado um diretório da CLI vazio
    E executo "addon install @modular-cli/fixture-spawner --trust --grant-spawn node --json"
    Quando executo "spawner eco --json"
    Então o código de saída é 0
    E o JSON tem "data.saida" igual a "\"olá do filho\""

  @REQ-PORT-11
  Cenário: Um executável declarado e não concedido falha com código 3
    Dado um diretório da CLI vazio
    E executo "addon install @modular-cli/fixture-spawner --trust --json"
    Quando executo "spawner eco --json"
    Então o código de saída é 3
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"CAPABILITY_DENIED\""

  @REQ-PORT-12
  Cenário: Nenhum processo filho sobra depois que o comando termina
    Dado um diretório da CLI vazio
    E executo "addon install @modular-cli/fixture-spawner --trust --grant-spawn node --json"
    E executo "spawner dormir --registro {cliHome}/filho.pid --json"
    Quando executo "spawner vivo --registro {cliHome}/filho.pid --json"
    Então o código de saída é 0
    E o JSON tem "data.vivo" igual a "false"

  @REQ-POL-04
  Cenário: Um diretório de desenvolvimento recebe o executável declarado sem concessão
    Dado um diretório da CLI vazio
    E o arquivo "dev/ator/package.json" do diretório da CLI com o conteúdo:
      """
      { "name": "@fixture/ator", "version": "1.0.0", "type": "module", "exports": { ".": "./dist/index.js" } }
      """
    E o arquivo "dev/ator/dist/index.js" do diretório da CLI com o conteúdo:
      """
      export default {
        id: "ator", name: "Ator", version: "1.0.0", apiVersion: 1, description: "Addon em desenvolvimento",
        permissions: { spawn: ["node"] },
        commands: [{
          path: ["ator", "eco"], summary: "Inicia node",
          loadHeadless: async () => ({
            execute: (_input, context) =>
              context.process
                .spawn("node", ["-e", "process.stdout.write('dev')"])
                .map(async (handle) => {
                  let saida = "";
                  for await (const chunk of handle.stdout) saida += Buffer.from(chunk).toString("utf8");
                  return { data: { saida } };
                }),
          }),
        }],
      };
      """
    E o diretório "dev/ator" da CLI é um addon em desenvolvimento
    Quando executo "ator eco --json"
    Então o código de saída é 0
    E o JSON tem "data.saida" igual a "\"dev\""
