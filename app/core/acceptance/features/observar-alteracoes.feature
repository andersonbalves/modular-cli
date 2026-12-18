# language: pt
Funcionalidade: Modo de observação
  Para desenvolver um addon sem repetir o comando a cada build
  Como autor de addon
  Quero que a CLI reexecute o comando quando o código que ele carrega mudar

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-WATCH-05
  Cenário: --watch é recusado em CI
    Dado a variável de ambiente "CI" com o valor "true"
    Quando executo "--watch valid ok"
    Então o código de saída é 2
    E o stdout está vazio
    E o stderr contém "--watch não pode ser usado em CI."

  @REQ-WATCH-05
  Cenário: --watch sem nenhum diretório de addon para observar
    Quando executo "--watch valid ok"
    Então o código de saída é 2
    E o stdout está vazio
    E o stderr contém "MODULAR_CLI_DEV_ADDONS"

  @REQ-WATCH-05
  Cenário: A recusa com --json é um envelope de falha
    Dado a variável de ambiente "CI" com o valor "true"
    Quando executo "--watch valid ok --json"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"WATCH_IN_CI\""
    E o stderr está vazio

  @REQ-CMD-11
  Cenário: --watch fora da primeira posição pertence ao comando
    Quando executo "valid ok --watch"
    Então o stderr não contém "Observando"

  @REQ-WATCH-01 @REQ-WATCH-02 @REQ-WATCH-03 @REQ-WATCH-04 @REQ-WATCH-06 @REQ-WATCH-08
  Cenário: Reescrever o build reinicia o comando com o código novo
    Dado o arquivo "dev/observado/package.json" do diretório da CLI com o conteúdo:
      """
      { "name": "@fixture/observado", "version": "1.0.0", "type": "module", "exports": { ".": "./dist/index.js" } }
      """
    E o arquivo "dev/observado/dist/index.js" do diretório da CLI com o conteúdo:
      """
      export default {
        id: "observado", name: "Observado", version: "1.0.0", apiVersion: 1, description: "Addon observado",
        commands: [{
          path: ["observado", "dizer"], summary: "Diz a palavra um",
          loadHeadless: async () => ({ execute: async (_input, context) => {
            context.logger.info("palavra: um");
            return { isOk: () => true, isErr: () => false, value: { data: { palavra: "um" } } };
          } }),
        }],
      };
      """
    E o diretório "dev/observado" da CLI é um addon em desenvolvimento
    Quando executo "--watch observado dizer --verbose", reescrevo "dev/observado/dist/index.js" com "export default { id: 'observado', name: 'Observado', version: '1.0.0', apiVersion: 1, description: 'Addon observado', commands: [{ path: ['observado', 'dizer'], summary: 'Diz a palavra dois', loadHeadless: async () => ({ execute: async (_i, c) => { c.logger.info('palavra: dois'); return { isOk: () => true, isErr: () => false, value: { data: { palavra: 'dois' } } }; } }) }] };" quando o stderr contiver "Aguardando alterações" e envio SIGINT quando o stderr contiver "palavra: dois"
    Então o código de saída é 0
    E o stderr contém "palavra: um"
    E o stderr contém "Reiniciando o comando"
    E o stderr contém "palavra: dois"

  @REQ-WATCH-02 @REQ-WATCH-09
  Cenário: A varredura detecta a alteração quando o sistema de arquivos não emite eventos
    Dado a variável de ambiente "MODULAR_CLI_WATCH_INTERVAL" com o valor "200"
    E o arquivo "dev/observado/package.json" do diretório da CLI com o conteúdo:
      """
      { "name": "@fixture/observado", "version": "1.0.0", "type": "module", "exports": { ".": "./dist/index.js" } }
      """
    E o arquivo "dev/observado/dist/index.js" do diretório da CLI com o conteúdo:
      """
      export default {
        id: "observado", name: "Observado", version: "1.0.0", apiVersion: 1, description: "Addon observado",
        commands: [{
          path: ["observado", "dizer"], summary: "Diz a palavra um",
          loadHeadless: async () => ({ execute: async (_input, context) => {
            context.logger.info("palavra: um");
            return { isOk: () => true, isErr: () => false, value: { data: { palavra: "um" } } };
          } }),
        }],
      };
      """
    E o diretório "dev/observado" da CLI é um addon em desenvolvimento
    Quando executo "--watch observado dizer --verbose", reescrevo "dev/observado/dist/index.js" com "export default { id: 'observado', name: 'Observado', version: '1.0.0', apiVersion: 1, description: 'Addon observado', commands: [{ path: ['observado', 'dizer'], summary: 'Diz a palavra dois', loadHeadless: async () => ({ execute: async (_i, c) => { c.logger.info('palavra: dois'); return { isOk: () => true, isErr: () => false, value: { data: { palavra: 'dois' } } }; } }) }] };" quando o stderr contiver "Aguardando alterações" e envio SIGINT quando o stderr contiver "palavra: dois"
    Então o código de saída é 0
    E o stderr contém "palavra: um"
    E o stderr contém "Reiniciando o comando"
    E o stderr contém "palavra: dois"
