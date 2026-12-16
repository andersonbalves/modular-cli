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

```typescript
ok({
  data: [{ id: "a", installed: true }],          // JsonValue, required
  message: "1 skill encontrada.",                // optional, PT-BR
  table: {                                        // optional
    columns: [{ key: "id", header: "Skill" }],
    rows: [{ id: "a" }],                          // string | number | boolean | null
  },
});
```

- Human: `message`, then `table`; with neither, `data` as indented JSON.
- `--json`: one envelope on stdout, `{"schemaVersion":1,"ok":true,"data":…,"message"?}`; `table` is not included (REQ-ERR-08).
- Failure, human: stderr `✖ [CATEGORY] message` plus `Dica: hint`. With `--json`: `{"ok":false,"error":{category,code,message,hint?,details?,source}}`; `cause` is dropped (REQ-ERR-09).

Return output; never write to `process.stdout` or `console`, which corrupts the envelope.
