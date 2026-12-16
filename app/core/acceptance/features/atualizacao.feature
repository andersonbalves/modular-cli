# language: pt
Funcionalidade: Atualização da CLI instalada
  Para manter a CLI atualizada sem quebrar a instalação atual
  Como pessoa usuária
  Quero atualizar, consultar e reverter a CLI com segurança

  Contexto:
    Dado uma instalação global da CLI publicada no registro local
    E executo a CLI instalada com "--version"

  @REQ-UPD-01
  Cenário: Atualizar para o canal dev quando já está nessa versão não altera nada
    Quando registro a versão ativa da CLI
    E executo a CLI instalada com "self update --channel dev"
    Então o código de saída é 0
    E o stdout contém "A CLI já está atualizada."
    E a versão ativa da CLI continua sendo a registrada

  @REQ-UPD-06
  Cenário: Uma versão inexistente falha e a instalação continua intacta
    Quando registro a versão ativa da CLI
    E executo a CLI instalada com "self update --version 9.9.9"
    Então o código de saída é 4
    E o stderr contém "9.9.9"
    E a versão ativa da CLI continua sendo a registrada

  @REQ-UPD-03
  Cenário: Reverter sem versão anterior informa que não há o que restaurar
    Quando executo a CLI instalada com "self rollback"
    Então o código de saída é 4
    E o stderr contém "Não há versão anterior para restaurar."

  @REQ-UPD-03
  Cenário: O status mostra a versão ativa e o canal
    Quando executo a CLI instalada com "self status"
    Então o código de saída é 0
    E o stdout contém "0.1.0-dev."
    E o stdout contém "Canal: dev"
