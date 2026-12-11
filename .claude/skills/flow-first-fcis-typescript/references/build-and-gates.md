# Build, strictness and layer-boundary gates

## 1. TypeScript compiler (`tsconfig.json`)

Enable full strictness so union exhaustiveness, indexed lookups and optional shapes are checked statically:

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

Adjust `module` / `moduleResolution` (`"Bundler"`) only when a bundler (Next.js, Vite) requires it. Never weaken `strict` flags or add `@ts-ignore` / `@ts-expect-error` in production code to silence a broken change.

## 2. Linting (ESLint `typescript-eslint` or Biome)

Enforce rules that protect FCIS contracts:

- `@typescript-eslint/no-explicit-any`: `"error"`
- `@typescript-eslint/no-non-null-assertion`: `"error"` on production files (allowed in `*.test.ts` / `*.spec.ts` fixtures)
- `@typescript-eslint/no-floating-promises`: `"error"` (catches un-awaited shell effects)
- `@typescript-eslint/switch-exhaustiveness-check`: `"error"`
- **Scoped purity rules** on `src/domain/**/*.ts` and `src/tui/**/*.state.ts` (excluding tests):
  disallow impure ambient APIs that slip past module-import checks because they live on globals:

  ```javascript
  // eslint.config.mjs excerpt
  {
    files: ["src/domain/**/*.ts", "src/tui/**/*.state.ts"],
    ignores: ["**/*.test.ts", "**/*.spec.ts"],
    rules: {
      "no-console": "error",
      "no-restricted-globals": ["error", "fetch", "process"],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "Pass current time as a parameter." },
        { object: "Math", property: "random", message: "Generate randomness in the shell and pass it in." },
        { object: "crypto", property: "randomUUID", message: "Generate IDs in the shell and pass them in." }
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "new Date() reads the system clock; pass `now: Date` from the shell."
        }
      ]
    }
  }
  ```

## 3. Layer-boundary check (`dependency-cruiser`)

Validate the full `layer > domain` dependency matrix (`domain`, `application`, `adapters/inbound`, `adapters/outbound`, optional root `tui`, `bootstrap`) in CI with `dependency-cruiser` (`.dependency-cruiser.cjs`):

```javascript
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-stays-pure",
      severity: "error",
      comment: "domain/ may only depend on domain/ and pure value libraries (never outer layers, frameworks or I/O).",
      from: { path: "^src/domain/", pathNot: "\\.(test|spec)\\.ts$" },
      to: {
        path: [
          "^src/(application|adapters|tui|bootstrap)/",
          "^node:(fs|fs/promises|net|http|https|http2|child_process|crypto|os|readline|worker_threads)",
          "^(hono|fastify|express|@nestjs/|next|@trpc/|commander|ink|react)",
          "^(pg|postgres|mysql2|better-sqlite3|drizzle-orm|kysely|@prisma/|typeorm|redis|ioredis)"
        ].join("|")
      }
    },
    {
      name: "application-no-inbound-tui-or-bootstrap",
      severity: "error",
      comment: "application/ orchestrates domain/ and adapters/outbound/ only — never inbound, tui, bootstrap or transport frameworks.",
      from: { path: "^src/application/", pathNot: "\\.(test|spec)\\.ts$" },
      to: {
        path: [
          "^src/(adapters/inbound|tui|bootstrap)/",
          "^(hono|fastify|express|@nestjs/|next|@trpc/|commander|ink|react)"
        ].join("|")
      }
    },
    {
      name: "inbound-no-direct-outbound-or-bootstrap",
      severity: "error",
      comment: "adapters/inbound/ calls application/ (and domain/ types), never bypassing application/ to call adapters/outbound/ or bootstrap/.",
      from: { path: "^src/adapters/inbound/", pathNot: "\\.(test|spec)\\.ts$" },
      to: { path: "^src/(adapters/outbound|bootstrap)/" }
    },
    {
      name: "tui-same-access-as-inbound",
      severity: "error",
      comment: "tui/ has the same access level as adapters/inbound/: application/ and domain/ only, never adapters/outbound/, adapters/inbound/ or bootstrap/.",
      from: { path: "^src/tui/", pathNot: "\\.(test|spec)\\.tsx?$" },
      to: { path: "^src/(adapters|bootstrap)/" }
    },
    {
      name: "tui-state-stays-pure",
      severity: "error",
      comment: "Pure TUI state reducers (*.state.ts) must not depend on Ink, React or Node I/O.",
      from: { path: "^src/tui/.*\\.state\\.ts$" },
      to: {
        path: [
          "^(ink|react)",
          "^node:(fs|fs/promises|net|http|https|child_process|os|readline)"
        ].join("|")
      }
    },
    {
      name: "outbound-no-inbound-tui-or-bootstrap",
      severity: "error",
      comment: "adapters/outbound/ never depends on inbound adapters, tui or bootstrap.",
      from: { path: "^src/adapters/outbound/", pathNot: "\\.(test|spec)\\.ts$" },
      to: { path: "^src/(adapters/inbound|tui|bootstrap)/" }
    }
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" }
  }
};
```

In monorepos, complement or replace the `domain/` rule by placing `domain/` in a dedicated workspace package whose `package.json` lists only `@standard-schema/spec`, `neverthrow` and `ts-pattern`.

## 4. Typical CI commands

```sh
pnpm tsc --noEmit                      # typecheck + exhaustiveness
pnpm eslint .                          # lint + global purity guards in domain/ and tui/*.state.ts
pnpm depcruise src                     # full layer-boundary matrix
pnpm vitest run --project unit         # *.test.ts unit + fast-check properties (sub-second)
pnpm vitest run --project integration  # *.int.test.ts HTTP edge / Testcontainers / fs suites
# post-deploy or post-build, inside acceptance/ (or tests/e2e/):
ACCEPTANCE_BASE_URL=https://staging.acme.dev ACCEPTANCE_ENV=staging pnpm --dir acceptance test
```

Use the package manager (`pnpm`, `npm`, `bun`, `yarn`) and script names already present in `package.json`, and report actual command outputs.
