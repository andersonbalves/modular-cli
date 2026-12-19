# Contract: manifest and commands

Specs: [addon-contract](../../../../openspec/specs/addon-contract/spec.md), [command-dispatch](../../../../openspec/specs/command-dispatch/spec.md), [addon-discovery](../../../../openspec/specs/addon-discovery/spec.md).

## Manifest (REQ-ADDON-01, 02, 03)

```typescript
import { defineAddon, defineCommand, tuiWhenFlag } from "@modular-cli/sdk";

export default defineAddon({
  id: "skills",                 // ^[a-z][a-z0-9]*(-[a-z0-9]+)*$, max 40
  name: "Skills",
  version: "0.1.0",             // same as package.json
  apiVersion: 1,
  description: "Gerenciamento de skills.",
  commandPrefix: "skills",      // optional; defaults to id
  permissions: { auth: true, env: ["SKILLS_TOKEN"], spawn: ["git"] }, // optional requests
  configFields: [{ key: "baseUrl", description: "URL base", type: "string" }],
  commands: [/* defineCommand(...) */],
});
```

The manifest is static data with no side effects. The host caches its data part and builds the command tree from the cache, so nothing in it may depend on the environment or the clock (REQ-DISC-02, 03). Optional `loadConfigSchema: async () => schema` returns a Standard Schema for the addon's config section.

The host decodes it with `validateManifest`; assert it in a test so a bad manifest fails before the CLI skips the addon with a warning (REQ-DISC-05).

## Commands (REQ-ADDON-04, 05)

```typescript
defineCommand({
  path: ["install", "skill"],                 // modular-cli install skill <name>
  summary: "Instala uma skill pelo nome",
  description: "…",                           // optional
  examples: ["modular-cli install skill x"],  // optional
  args: [{ name: "name", description: "Nome", required: true }], // variadic: last only
  options: [{ name: "force", short: "f", type: "boolean", description: "…" }], // string | number | boolean
  // a "string" option with valueOptional: true also accepts the bare flag (`--resume` or `--resume <id>`)
  resolveMode: tuiWhenMissingArgs(["name"]),  // only with loadTui
  loadHeadless: async () => (await import("./adapters/inbound/handlers.js")).installHandler,
  loadTui: () => import("./tui/InstallView.js"), // module exporting `View`
});
```

- A `HeadlessModule` is `{ execute(input, context) }` returning `Result<HeadlessOutput, CliError>` or `ResultAsync`; `context` is a `HeadlessContext`.
- Each command needs `loadHeadless`, `loadTui` or both. A command with only `loadTui` is interactive: it opens the view on a terminal, help marks it `[interativo]`, and under `--json`, `--no-tui`, CI or without a TTY it fails with `VALIDATION/TUI_REQUIRED` (exit 2). Prefer giving every command a headless path.
- `input.args` values are `string | string[] | undefined`; `input.options` values are `string | number | boolean | undefined`. Both are untrusted: decode them in the handler, even when the arg is `required`.
- Relative imports end in `.js`.
- Paths are unique within the manifest; segments, arg and option names are lowercase kebab-case.

## Execution mode (REQ-ADDON-06)

`resolveMode` picks `headless` or `tui`. Use the helpers: `tuiWhenFlag("interactive")`, `tuiWhenMissingArgs([...])`, `tuiWhenInteractive`. All return `headless` under `--json`, `--no-tui`, CI or without a TTY. Without both `resolveMode` and `loadTui`, the command is headless; without `loadHeadless`, it always resolves to `tui`.

The host owns the global flags `--json`, `--no-tui`, `--simulate-tui`, `--verbose`, `--debug-telemetry` and `--theme`; do not declare options with those names.

## Namespace (REQ-ADDON-07)

First path segment: a governed group (`install`, `list`, `init`, `uninstall`, `update`) or `commandPrefix`. Reserved, never usable: `config`, `addon`, `self`, `login`, `logout`, `auth`, `help`, `version`. Under a governed group, pick a noun this addon owns, since other addons share the group.

## Permissions (REQ-ADDON-08, REQ-POL-04)

Declarations are requests. What the addon gets is `context.permissions`:

| Permission | builtin / official | community (includes tarball and dev directories) |
|---|---|---|
| `auth` | declared ∩ catalog ceiling | never |
| `env` | declared ∩ catalog ceiling | declared ∩ the user's `--grant-env` |
| `spawn` (executable names) | declared ∩ catalog ceiling | declared ∩ the user's `--grant-spawn` (dev directories: declared, no grant) |

The trust tier is computed by the host (REQ-POL-03). Write the command so a denied permission yields a clear failure, not a crash.
