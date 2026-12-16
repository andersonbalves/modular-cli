# language: pt
Funcionalidade: Opt-out de telemetria e eventos de auditoria
  Para que a pessoa decida sobre a telemetria de uso sem perder a auditoria de segurança
  Como pessoa que usa a CLI
  Quero desativar a telemetria de uso e saber o que continua sendo enviado

  Contexto:
    Dado que os coletores de telemetria estão no ar
    E um diretório da CLI com os addons de fixture instalados
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli:
        telemetry:
          enabled: false
      """

  @REQ-TEL-04
  Cenário: Com a telemetria desativada e sem evento de segurança nada é gravado
    Quando executo "valid hello Ana --json --debug-telemetry"
    Então o código de saída é 0
    E o stderr não contém "\"t\":"
    E o diretório "outbox" da CLI não tem arquivos

  @REQ-TEL-04 @REQ-TEL-05
  Cenário: Eventos de auditoria continuam sendo enviados com a telemetria desativada
    Dado a variável de ambiente "OUTRA_VARIAVEL" com o valor "outra"
    Quando executo "envy ler --json --debug-telemetry"
    Então o código de saída é 0
    E o stderr contém um registro de auditoria "security.env_denied"
    E o stderr não contém registros de telemetria do tipo "span"
    E o stderr não contém registros de telemetria do tipo "log"
    E o coletor Datadog emulado recebe o evento de auditoria "security.env_denied" do trace

  @REQ-TEL-04
  Cenário: config show informa que a auditoria continua ativa
    Quando executo "config show"
    Então o código de saída é 0
    E o stdout contém "Eventos de auditoria de segurança continuam sendo enviados mesmo com a telemetria desativada."

  @REQ-TEL-04
  Cenário: Com a telemetria ativada config show não menciona a auditoria
    Dado o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli:
        telemetry:
          enabled: true
      """
    Quando executo "config show"
    Então o código de saída é 0
    E o stdout não contém "auditoria"
