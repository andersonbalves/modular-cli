# @modular-cli/addon-devin

Addon de exemplo construído apenas sobre o `@modular-cli/sdk`, demonstrando configuração por addon (`baseUrl`) e chamadas autenticadas via `context.auth.fetch` (`permissions: { auth: true }`).

## Comandos

- `devin sessions list` — lista sessões Devin usando `auth.fetch` (retorna `AUTH/NO_SESSION` quando não há sessão ativa).

## Configuração

```bash
modular-cli config addon devin set baseUrl https://api.devin.ai
```
