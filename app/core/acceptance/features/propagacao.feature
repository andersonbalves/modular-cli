# language: pt
Funcionalidade: Propagação do trace para serviços corporativos
  Para ligar a execução da CLI ao trace dos serviços que ela chama
  Como pessoa que investiga um problema de ponta a ponta
  Quero que o contexto do trace viaje só para os hosts que a política lista

  @REQ-PROP-01 @REQ-PROP-02 @REQ-PROP-03 @REQ-PROP-04
  Cenário: O serviço corporativo continua o mesmo trace que chega ao Datadog emulado
    Dado que os coletores de telemetria estão no ar
    E o registro de requisições do stub Devin está vazio
    E um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      devin:
        baseUrl: http://localhost:48086
      """
    Quando executo "addon install @modular-cli/addon-devin@dev --json"
    Então o código de saída é 0
    Quando executo "login --json"
    Então o código de saída é 0
    Quando executo "devin sessions list --json --debug-telemetry"
    Então o código de saída é 0
    E o stderr contém registros de telemetria de um único trace
    E o stub Devin recebeu o traceparent do trace exportado
    E o coletor Datadog emulado recebe esse trace
    E o trace exportado contém um span de cliente HTTP

  @REQ-PROP-01 @REQ-PROP-02
  Cenário: Um host que a política não lista recebe a chamada sem cabeçalhos de trace
    Dado que os coletores de telemetria estão no ar
    E um diretório da CLI com os addons de fixture instalados
    E um servidor HTTP de terceiros local
    Quando executo "telemetria buscar {terceiros} --json --debug-telemetry"
    Então o código de saída é 0
    E o servidor de terceiros recebeu uma requisição
    E o servidor de terceiros não recebeu o cabeçalho "traceparent"
    E o servidor de terceiros não recebeu o cabeçalho "tracestate"
    E o stderr contém registros de telemetria de um único trace
    E o trace exportado contém um span de cliente HTTP
