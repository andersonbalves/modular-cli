# language: pt
Funcionalidade: Consultas do host por MCP (protótipo)
  Como mantenedor da CLI
  Quero expor apenas consultas de leitura aprovadas a um cliente MCP local
  Para avaliar o catálogo sem abrir execução de comandos

  Contexto:
    Dado um diretório da CLI temporário

  @REQ-MCP-01
  Cenário: O cliente vê somente as tools aprovadas
    Dado um arquivo de grants com "self_commands, self_describe"
    Quando o cliente MCP lista as tools
    Então as tools listadas são "self_commands, self_describe"

  @REQ-MCP-02
  Cenário: A chamada permitida concorda com a consulta da CLI
    Dado um arquivo de grants com "self_commands"
    Quando o cliente MCP chama "self_commands"
    Então o resultado é igual ao de "self commands --json"
    E o diretório da CLI continua inalterado

  @REQ-MCP-02
  Cenário: A descrição de um comando concorda com a consulta da CLI
    Dado um arquivo de grants com "self_describe"
    Quando o cliente MCP chama "self_describe" com o caminho "self doctor"
    Então o resultado é igual ao de "self describe self doctor --json"
    E o diretório da CLI continua inalterado

  @REQ-MCP-02
  Cenário: Um grant revogado depois da listagem é negado
    Dado um arquivo de grants com "self_commands"
    E o cliente MCP já listou as tools
    Quando o arquivo de grants passa a conter ""
    E o cliente MCP chama "self_commands"
    Então a chamada falha com "AUTH/CAPABILITY_DENIED"
    E o diretório da CLI continua inalterado

  @REQ-MCP-02
  Cenário: Sem consentimento disponível não há execução
    Quando o cliente MCP chama "self_commands"
    Então a chamada falha com "AUTH/CAPABILITY_DENIED"

  @REQ-MCP-02
  Cenário: Uma falha do host não expõe detalhes
    Dado um arquivo de grants com "self_commands"
    E que o arquivo de configuração da CLI não pode ser lido
    Quando o cliente MCP chama "self_commands"
    Então a chamada falha com "INTERNAL/UNEXPECTED_FAILURE"
    E o diretório da CLI continua inalterado

  @REQ-MCP-02
  Esquema do Cenário: Falhas devolvem um erro sanitizado sem encerrar a sessão
    Dado um arquivo de grants com "self_commands, self_describe"
    Quando o cliente MCP chama "<tool>" com o caminho "<caminho>"
    Então a chamada falha com "<erro>"
    E a sessão continua respondendo
    E o diretório da CLI continua inalterado

    Exemplos:
      | tool          | caminho      | erro                                |
      | self_describe | --json       | VALIDATION/SCHEMA_VALIDATION_FAILED |
      | self_describe | nao-existe   | NOT_FOUND/COMMAND_NOT_FOUND         |
      | self_update   | self         | NOT_FOUND/COMMAND_NOT_FOUND         |
