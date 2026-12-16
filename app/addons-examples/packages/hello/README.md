# @modular-cli/addon-hello

Addon de exemplo mínimo, com um comando apenas headless e um comando com tela (TUI).

## Comandos

- `hello say [name]` — cumprimenta o nome informado (padrão: `mundo`).
- `hello ask [name]` — sem o nome, em um terminal interativo, abre a tela que o pergunta; com o nome, ou com `--json` / `--no-tui`, roda headless.

## Fluxo

```mermaid
flowchart TD
  A[argumento ou campo de texto] --> B{nome presente?}
  B -- "say: não" --> C[usa mundo] --> E
  B -- "ask: não, terminal interativo" --> T[tela pergunta o nome] --> E
  B -- "ask: não, headless" --> F1[/NAME_REQUIRED/]
  B -- sim --> E{1 a 40 caracteres?}
  E -- não --> F2[/INVALID_NAME/]
  E -- sim --> O[saudação]
```

## Requisitos

| ID | Comportamento | Evidência |
|---|---|---|
| REQ-HELLO-01 | cumprimenta o nome sem espaços nas pontas; `say` usa `mundo` por padrão | `greeting.test.ts`, `index.test.ts` |
| REQ-HELLO-02 | nome vazio ou longo demais falha com `VALIDATION/INVALID_NAME` | `greeting.test.ts`, `index.test.ts` |
| REQ-HELLO-03 | `ask <name>` funciona headless | `index.test.ts` |
| REQ-HELLO-04 | `ask` headless sem nome falha com `VALIDATION/NAME_REQUIRED` | `index.test.ts` |
| REQ-HELLO-05 | a tela só abre sem nome, em terminal interativo | `index.test.ts` |
| REQ-HELLO-06 | a tela cumprimenta o nome digitado ou recebido | `AskView.test.tsx`, `ask-view.state.test.ts` |
| REQ-HELLO-07 | a tela mostra a falha e sai com o exit code dela | `AskView.test.tsx`, `ask-view.state.test.ts` |
