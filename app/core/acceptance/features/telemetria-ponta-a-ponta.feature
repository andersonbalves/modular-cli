# language: pt
Funcionalidade: Telemetria ponta a ponta
  Para enxergar as execuções da CLI na observabilidade corporativa
  Como pessoa que mantém a plataforma
  Quero que cada execução chegue ao coletor sem que o addon precise instrumentar nada

  Contexto:
    Dado que os coletores de telemetria estão no ar
    E um diretório da CLI com os addons de fixture instalados

  @REQ-TEL-01 @REQ-TEL-06 @REQ-TEL-07
  Cenário: O trace de um comando com span de addon chega ao Datadog emulado
    Quando executo "telemetria trabalhar --json --debug-telemetry"
    Então o código de saída é 0
    E o stderr contém registros de telemetria de um único trace
    E o coletor Datadog emulado recebe esse trace
    E o trace exportado contém o span "command telemetria trabalhar"
    E o trace exportado contém o span "trabalho" filho do span "command telemetria trabalhar"
    E o recurso exportado tem "service.name" igual a "modular-cli"

  @REQ-TEL-08
  Cenário: A saída de depuração não suja o stdout no modo JSON
    Quando executo "telemetria trabalhar --json --debug-telemetry"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "ok" igual a "true"
    E o stderr contém um registro de telemetria do tipo "span"
    E o stderr contém um registro de telemetria do tipo "log"

  @REQ-TEL-08
  Cenário: Sem a opção de depuração nada de telemetria aparece no stderr
    Quando executo "telemetria trabalhar --json"
    Então o código de saída é 0
    E o stderr não contém "\"t\":"
