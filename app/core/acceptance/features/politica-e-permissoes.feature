# language: pt
Funcionalidade: Política e permissões
  Para que um addon só alcance o que a política permite
  Como pessoa que usa a CLI
  Quero que variáveis de ambiente fora do teto não vazem

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados
    E a variável de ambiente "SEGREDO_DO_TESTE" com o valor "valor-secreto"
    E a variável de ambiente "OUTRA_VARIAVEL" com o valor "outra"

  @REQ-POL-04
  Cenário: Um addon oficial lê só o que o teto permite
    Quando executo "envy ler --json"
    Então o código de saída é 0
    E o JSON tem "data.home" igual a "true"
    E o JSON tem "data.segredo" igual a "null"
    E o JSON tem "data.outra" igual a "null"
    E o stdout não contém "valor-secreto"

  @REQ-POL-05
  Cenário: Nenhum valor negado aparece na saída nem no stderr
    Quando executo "envy ler --verbose"
    Então o código de saída é 0
    E o stdout não contém "valor-secreto"
    E o stderr não contém "valor-secreto"

  @REQ-POL-03
  Cenário: Um addon fora do catálogo é da comunidade e não lê variáveis sem concessão
    Quando executo "throws lanca --help"
    Então o stdout contém "community"

  @REQ-POL-01
  Cenário: O arquivo config.yaml não pode adicionar registros confiáveis
    Dado o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      trustedRegistries: ["evil.example"]
      """
    Quando executo "valid hello --help"
    Então o código de saída é 0
    E o stderr contém "trustedRegistries"
    E o stdout contém "Origem: valid [official via registry]"
