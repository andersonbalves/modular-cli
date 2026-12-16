# Build, strictness and layer-boundary gates

## 1. TypeScript 7 (`tsconfig.json`)

TypeScript 7 is the native compiler and ships **no compiler JavaScript API**. `tsc` is the type-check gate only; any tool that imports the `typescript` package to parse code (linters with type information, API report generators, boundary checkers with TS pre-compilation) does not work with it. Check a tool against TS 7 before adding it.

```json
{
  "compilerOptions": {
    "target": "es2024",
    "lib": ["es2024"],
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noPropertyAccessFromIndexSignature": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

`erasableSyntaxOnly` rules out `enum`, parameter properties and namespaces. Use `"Bundler"` resolution only when a bundler requires it. Never weaken `strict` flags or add `@ts-ignore` / `@ts-expect-error` in production code to silence a broken change.

## 2. Lint and format (oxlint, oxfmt)

`oxfmt` formats code and config files; Markdown is left to authors. `oxlint` runs the `correctness` category as errors plus purity guards on the core, as an override:

```json
{
  "plugins": ["typescript", "oxc"],
  "categories": { "correctness": "error" },
  "overrides": [
    {
      "files": ["**/src/**/domain/**", "**/*.state.ts", "**/*.state.tsx"],
      "rules": {
        "no-restricted-imports": ["error", { "paths": ["node:fs", "node:fs/promises", "node:child_process", "node:net", "node:http", "react", "ink"] }],
        "no-restricted-globals": ["error", "process", "fetch"],
        "no-console": "error",
        "no-restricted-properties": [
          "error",
          { "object": "Date", "property": "now", "message": "Pass the current time as a parameter." },
          { "object": "Math", "property": "random", "message": "Generate randomness in the shell." },
          { "object": "crypto", "property": "randomUUID", "message": "Generate ids in the shell." }
        ]
      }
    }
  ]
}
```

oxlint has no `no-restricted-syntax`, so an argument-less `new Date()` passes it. Cover that in the boundary script: parse `domain/` and `*.state.ts` with `oxc-parser` and report the node with file, line and column.

## 3. Layer boundaries (`dependency-cruiser` with swc)

`dependency-cruiser` checks the `layer > domain` matrix with `parser: "swc"` (needs `@swc/core`) and **without** `tsPreCompilationDeps`, which would require the missing compiler API. Keep a fixture per forbidden direction (import, `import type`, re-export, dynamic `import()`, `.tsx`) so the gate is proven to fail.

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
    parser: "swc"
  }
};
```

A project may drive the same matrix from a script instead of `.dependency-cruiser.cjs` (`scripts/boundaries.ts`); use what the project has. Multi-package rules: [workspace.md](workspace.md).

## 4. Coverage thresholds (Vitest, v8)

```typescript
coverage: {
  provider: "v8",
  include: ["src/**/*.{ts,tsx}"], // packages/**/src/** in a workspace
  exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts", "**/bootstrap/bin.ts"],
  thresholds: {
    lines: 90,
    "**/src/**/domain/**": { lines: 95 },
    "**/*.state.{ts,tsx}": { lines: 95 },
  },
},
```

Vitest transpiles without the compiler API, so type checking stays a separate gate. Never lower a threshold to make a change pass.

## 5. Typical CI commands

```sh
pnpm oxfmt --check
pnpm oxlint
pnpm tsc --noEmit                      # typecheck + exhaustiveness
pnpm run boundaries                    # layer matrix + new Date() check
pnpm vitest run --coverage             # unit, property, integration + thresholds
# post-deploy or post-build, inside acceptance/ (or tests/e2e/):
ACCEPTANCE_BASE_URL=https://staging.acme.dev ACCEPTANCE_ENV=staging pnpm --dir acceptance test
```

Use the package manager and script names already present in `package.json`, and report actual command outputs.
