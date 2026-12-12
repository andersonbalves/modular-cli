# language: pt
Funcionalidade: Consentimento para addons da comunidade
  Como usuário da CLI
  Quero que addons fora do catálogo exijam consentimento explícito em modo headless

  @REQ-INST-07
  Cenário: Addon da comunidade em modo headless sem --trust falha com CONSENT_REQUIRED
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/fixture-postinstall --json"
    Então o código de saída é 3
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"CONSENT_REQUIRED\""
    E o arquivo "addons/current" do diretório da CLI não existe

  @REQ-INST-07
  Cenário: Addon da comunidade com --trust e --grant-env registra apenas as variáveis concedidas
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/fixture-postinstall --trust --grant-env PIFX_TOKEN --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "data.trustTier" igual a "\"community\""
    E o JSON tem "data.effective.env" igual a "[\"PIFX_TOKEN\"]"
