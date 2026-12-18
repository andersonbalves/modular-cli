# Failures and output

Specs: [error-model](../../../../openspec/specs/error-model/spec.md), [addon-execution](../../../../openspec/specs/addon-execution/spec.md).

## CliError (REQ-ERR-01 to 04)

Plain frozen data, built with one factory per category:

```typescript
return err(
  cliError.notFound("SKILL_NOT_FOUND", `Skill desconhecida: ${name}.`, {
    hint: "Execute modular-cli list skill.",
    details: { name },          // string | number | boolean only
    // cause, recoverable
  }),
);
```

| Factory | Category | Exit |
|---|---|---|
| `cliError.internal` | `INTERNAL` (never recoverable) | 1 |
| `cliError.validation` | `VALIDATION` | 2 |
| `cliError.auth` | `AUTH` | 3 |
| `cliError.notFound` | `NOT_FOUND` | 4 |
| `cliError.conflict` | `CONFLICT` | 5 |
| `cliError.network` | `NETWORK` | 6 |
| `cliError.cancelled(message?)` | `CANCELLED` | 130 |

The `code` is the stable contract (`^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$`); message and hint may change. Own codes for your domain; SDK codes are listed in `ERROR_CATALOG` (REQ-ERR-05) and arrive from the ports and `decode`.

Decode untrusted data with `decode(schema, input)` / `decodeSync` and any Standard Schema; failures are `VALIDATION/SCHEMA_VALIDATION_FAILED` (REQ-ERR-07).

## Safety net (REQ-EXEC-06)

A handler that throws, rejects or returns anything but a `Result` of `HeadlessOutput` / `CliError` becomes `INTERNAL/UNEXPECTED_FAILURE` and an audit event. `throw` a `CliError` counts as a violation too. Wrap I/O promises with `ResultAsync.fromPromise(p, toCliError)`.

## Success output (REQ-ADDON-05, REQ-CMD-06, 07)

`HeadlessOutput` is `{ data, blocks? }`. `data` is the machine contract; `blocks` are the human presentation, drawn by the host (spec: [headless-presentation](../../../../openspec/specs/headless-presentation/spec.md)).

```typescript
ok({
  data: [{ id: "a", installed: true }],          // JsonValue, required
  blocks: [                                       // optional, PT-BR text
    { kind: "status", level: "success", text: "1 skill encontrada." },
    {
      kind: "table",
      columns: [{ key: "id", header: "Skill" }],
      rows: [{ id: "a" }],                        // string | number | boolean | null
    },
  ],
});
```

| Block | Fields | Use for |
|---|---|---|
| `status` | `level` (`success`, `error`, `warning`, `info`), `text` | The outcome in one line: `✔ Sucesso: …` |
| `text` | `text`, `tone?` (`primary`, `secondary`, `muted`) | A paragraph; `muted` for side notes and next steps |
| `table` | `columns` (`key`, `header`, `width?`), `rows` | Lists of records; row keys must be column keys |
| `tree` | `nodes` (`label`, `children?`) | Hierarchies |
| `keyValue` | `entries` (`key`, `value`) | One record's fields |
| `section` | `title`, `blocks` | Grouping; nests at most 3 levels |
| `list` | `items`, `ordered?` | Short enumerations |
| `code` | `text`, `language?` | Commands or snippets to copy |

The vocabulary is closed. The host applies the theme, `NO_COLOR` and the terminal width, and strips control and escape sequences from every string, so pass plain text: never ANSI codes. A block outside the vocabulary fails the command with `INTERNAL/INVALID_ADDON_OUTPUT` (exit 1) before anything is written (REQ-PRES-01, 03, 05).

- Human: the blocks in order; without `blocks`, `data` as indented JSON.
- `--json`: one envelope on stdout, `{"schemaVersion":1,"ok":true,"data":…}`; blocks are never part of it (REQ-ERR-08).
- Failure, human: stderr `✖ [CATEGORY] message` plus `Dica: hint`. With `--json`: `{"ok":false,"error":{category,code,message,hint?,details?,source}}`; `cause` is dropped (REQ-ERR-09).

Return output; never write to `process.stdout` or `console`, which corrupts the envelope. `verifyAddon` reports any such write, and the generated project's lint rejects them.

## Waiting: `context.ui` (REQ-PORT-10, REQ-PRES-06 to 09)

Headless handlers receive a `HeadlessContext`, the `AddonContext` plus `ui`. Use it whenever the handler waits on something the user would notice (a request, a long loop):

```typescript
execute(_input, context) {
  const waiting = context.ui.spinner("Consultando sessões…");
  return context.auth
    .fetch(url)
    .map((response) => {
      waiting.stop();                          // or succeed(text) to leave a line
      return toOutput(response);
    })
    .mapErr((error) => {
      waiting.fail();
      return error;
    });
}
```

- `ui.spinner(label)` returns `update`, `succeed(text?)`, `fail(text?)`, `stop()`.
- `ui.progress({ total, label? })` returns `advance(n?)`, `set(value, label?)`, `done()`, `fail()`. A non-positive `total` makes it indeterminate; values are clamped.
- It writes to stderr only: animated on a terminal, one line per milestone with `--verbose` outside one, silent otherwise. It never throws and never changes the outcome; a handle left open is closed by the host.
- Views do not get `ui`: use `Spinner`, `ProgressBar` or `TaskList` from `tui-components`.
