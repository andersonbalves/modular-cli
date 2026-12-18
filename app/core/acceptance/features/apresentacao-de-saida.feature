# language: pt
Funcionalidade: Apresentação da saída
  Para que todos os addons tenham a mesma aparência
  Como pessoa que usa a CLI
  Quero que a CLI desenhe os blocos e o andamento dos comandos

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-PRES-01 @REQ-CMD-06
  Cenário: Blocos aparecem na saída humana
    Quando executo "valid blocos"
    Então o código de saída é 0
    E o stdout contém "Erro: algo falhou"
    E o stdout contém "chave"
    E o stdout contém "valor"

  @REQ-PRES-02
  Cenário: Com --json os blocos não entram no envelope
    Quando executo "valid blocos --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "data.blocos" igual a "true"
    E o JSON não tem "blocks"
    E o stdout não contém "algo falhou"

  @REQ-PRES-03
  Cenário: Bloco fora do vocabulário é uma falha do addon
    Quando executo "valid invalido"
    Então o código de saída é 1
    E o stdout está vazio
    E o stderr contém "[INTERNAL]"

  @REQ-PRES-03
  Cenário: Bloco inválido com --json é um envelope de falha
    Quando executo "valid invalido --json"
    Então o código de saída é 1
    E o stdout é um único documento JSON
    E o JSON tem "ok" igual a "false"
    E o JSON tem "error.code" igual a "\"INVALID_ADDON_OUTPUT\""
    E o JSON tem "error.source" igual a "\"valid\""

  @REQ-PRES-04 @REQ-VIS-04
  Cenário: Com NO_COLOR a saída não tem cor e o status continua identificável
    Dado a variável de ambiente "NO_COLOR" com o valor "1"
    Quando executo "valid blocos"
    Então o código de saída é 0
    E o stdout contém "✖ Erro: algo falhou"
    E o stdout não contém "[31m"
    E o stdout não contém "[91m"

  @REQ-PRES-05
  Cenário: Sequências de escape do addon nunca chegam ao terminal
    Quando executo "valid blocos"
    Então o código de saída é 0
    E o stdout contém "texto limpo"
    E o stdout não contém "titulo"
    E o stdout não contém "[2J"

  @REQ-PRES-06 @REQ-PRES-07
  Cenário: Com stderr redirecionado o andamento fica em silêncio
    Quando executo "valid progresso"
    Então o código de saída é 0
    E o stdout contém "concluído"
    E o stderr não contém "processando"

  @REQ-PRES-06 @REQ-PRES-07
  Cenário: Com --verbose o andamento vira uma linha por marco no stderr
    Quando executo "valid progresso --verbose"
    Então o código de saída é 0
    E o stdout contém "concluído"
    E o stderr contém "processando: iniciado"
    E o stderr contém "processando: 50%"
    E o stderr contém "processando: 100%"
    E o stderr contém "processando: concluído"

  @REQ-PRES-07
  Cenário: Em CI com --verbose o andamento também vira linhas
    Dado a variável de ambiente "CI" com o valor "1"
    Quando executo "valid progresso --verbose"
    Então o código de saída é 0
    E o stderr contém "processando: 10%"
    E o stdout não contém "processando"

  @REQ-CMD-05
  Cenário: Um comando só visual falha sem terminal interativo
    Quando executo "valid painel"
    Então o código de saída é 2
    E o stdout está vazio
    E o stderr contém "[VALIDATION]"

  @REQ-CMD-05
  Cenário: Um comando só visual com --json é um envelope de uso
    Quando executo "valid painel --json"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"TUI_REQUIRED\""

  @REQ-CMD-03 @REQ-CMD-05
  Cenário: A ajuda marca o comando só visual como interativo
    Quando executo "valid --help"
    Então o código de saída é 0
    E o stdout contém "[interativo]"
