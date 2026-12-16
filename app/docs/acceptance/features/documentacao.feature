# language: pt
Funcionalidade: Documentação do modular-cli

  @REQ-DOC-01
  Cenário: Navegar e pesquisar em uma hospedagem estática com prefixo
    Dado que o site foi exportado com um prefixo e sem acesso externo
    Quando acesso uma página interna e pesquiso localmente
    Então a navegação, os temas, os recursos e a pesquisa funcionam
    E as quatro seções da página inicial estão disponíveis

  @REQ-DOC-02
  Cenário: Seguir os guias de usuário e de Addon
    Dado que os pré-requisitos do registro estão disponíveis
    Quando sigo os guias de instalação e do Hello
    Então consigo configurar e usar a CLI e publicar um Addon de teste
    E encontro os guias de arquitetura e contribuição

  @REQ-DOC-03
  Cenário: Atualizar referências a partir das fontes públicas
    Dado que uma opção pública ou assinatura do SDK mudou
    Quando gero a documentação
    Então a referência reflete a alteração
    E metadados ausentes impedem a geração

  @REQ-DOC-04
  Cenário: Explorar um diagrama e recuperar um diagrama inválido
    Dado que uma página contém diagramas Mermaid válidos e inválidos
    Quando uso os controles de navegação e exportação do diagrama
    Então posso explorar, copiar e exportar o diagrama válido
    E o código fonte do diagrama inválido permanece disponível com um diagnóstico

  @REQ-DOC-05
  Cenário: Ler e reproduzir exemplos reais do Hello
    Dado que os exemplos foram capturados da CLI
    Quando leio a saudação e reproduzo a sessão interativa
    Então vejo a saída e os estilos preservados e posso copiar o comando
    E posso pausar e reiniciar a sessão com a transcrição acessível

  @REQ-DEV-08
  Cenário: Isolar o ambiente da captura
    Dado que existem credenciais e Addons no ambiente do desenvolvedor
    Quando executo uma captura de documentação
    Então a captura usa diretórios temporários sem essas credenciais ou Addons

  @REQ-DEV-09
  Cenário: Interromper a verificação agregada em falha
    Dado que a verificação do projeto core falha
    Quando executo a verificação agregada
    Então o comando falha e identifica o projeto core

  @REQ-DEV-11
  Cenário: Gerar exemplos novos e rejeitar capturas inseguras
    Dado que não existem gravações anteriores
    Quando gero o site com cenários válidos
    Então a exportação contém exemplos recém-validados
    E uma captura insegura ou interrompida não publica saída parcial

  @REQ-GATE-17
  Cenário: Verificar os commits enviados antes do push
    Dado que um push atualiza referências para commits distintos
    Quando executo a verificação de documentação
    Então cada commit enviado é verificado sem alterar arquivos rastreados
    E uma captura inválida bloqueia o push
