# language: pt
Funcionalidade: Vitrine de componentes
  Para ver a identidade visual da CLI sem escrever código
  Como autora ou mantenedor de addons
  Quero um addon de exemplo que mostre cada componente, bloco e comportamento de andamento

  Contexto:
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-showcase@dev --json"
    Então o código de saída é 0

  @REQ-SHOW-09 @REQ-SHOW-01
  Cenário: O pacote publicado com os exemplos instala sem pedir permissões
    Então o stdout é um único documento JSON
    E o JSON tem "data.packageName" igual a "\"@modular-cli/addon-showcase\""

  @REQ-SHOW-02
  Cenário: O catálogo lista o que a vitrine cobre e onde ver
    Quando executo "showcase catalog"
    Então o código de saída é 0
    E o stdout contém "showcase demo Stack"
    E o stdout contém "showcase blocks --kind table"
    E o stdout contém "showcase progress"

  @REQ-SHOW-02 @REQ-SHOW-03
  Cenário: O catálogo com --json é um único envelope com todas as entradas
    Quando executo "showcase catalog --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "ok" igual a "true"
    E o stdout contém "block:keyValue"
    E o stdout contém "ui:spinner"
    E o stdout contém "DataTable"

  @REQ-SHOW-07
  Cenário: Um único tipo de bloco
    Quando executo "showcase blocks --kind table"
    Então o código de saída é 0
    E o stdout contém "Mantenedora"
    E o stdout não contém "Seção de exemplo"

  @REQ-SHOW-07
  Cenário: Todos os tipos de bloco, cada um sob o seu título
    Quando executo "showcase blocks"
    Então o código de saída é 0
    E o stdout contém "Seção de exemplo"
    E o stdout contém "Mantenedora"

  @REQ-SHOW-07
  Cenário: Tipo de bloco desconhecido lista os tipos válidos
    Quando executo "showcase blocks --kind nada"
    Então o código de saída é 2
    E o stdout está vazio
    E o stderr contém "[VALIDATION]"
    E o stderr contém "Tipos válidos: status, text, table"

  @REQ-SHOW-07
  Cenário: A demonstração de erro falha com a categoria pedida
    Quando executo "showcase errors --category not-found"
    Então o código de saída é 4
    E o stdout está vazio
    E o stderr contém "[NOT_FOUND]"
    E o stderr contém "Dica:"

  @REQ-SHOW-07
  Cenário: Categoria de erro desconhecida lista as válidas
    Quando executo "showcase errors --category nada"
    Então o código de saída é 2
    E o stderr contém "Categorias válidas: validation, not-found"

  @REQ-SHOW-07 @REQ-SHOW-08
  Cenário: O andamento com stderr redirecionado deixa só o resultado
    Quando executo "showcase progress --steps 5 --delay 0"
    Então o código de saída é 0
    E o stdout contém "Barra concluída em 5 passos"
    E o stderr está vazio

  @REQ-SHOW-07
  Cenário: O spinner termina em sucesso
    Quando executo "showcase spinner --delay 0"
    Então o código de saída é 0

  @REQ-SHOW-02
  Cenário: A galeria em CI pede um terminal interativo
    Dado a variável de ambiente "CI" com o valor "1"
    Quando executo "showcase gallery"
    Então o código de saída é 2
    E o stderr contém "requer um terminal interativo"

  @REQ-SHOW-10
  Cenário: Componente desconhecido falha listando os válidos
    Quando executo "showcase demo Nope --json"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "error.category" igual a "\"VALIDATION\""
    E o JSON tem "error.code" igual a "\"UNKNOWN_COMPONENT\""
    E o stdout contém "SelectList"

  @REQ-SHOW-10
  Cenário: A demonstração de um componente em CI pede um terminal interativo
    Dado a variável de ambiente "CI" com o valor "true"
    Quando executo "showcase demo SelectList"
    Então o código de saída é 2
    E o stderr contém "[VALIDATION]"
    E o stderr contém "requer um terminal interativo"

  @REQ-SHOW-04 @REQ-SHOW-06
  Cenário: A galeria desenha a lista e a prévia com --simulate-tui
    Quando executo "showcase gallery --simulate-tui"
    Então o código de saída é 0
    E o stdout contém "Componentes"
    E o stdout contém "Prévia"
    E o stdout contém "Fundação"
