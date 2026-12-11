// Self-contained on purpose: prek runs commitlint in an isolated Node environment where shareable
// configs (`extends`) cannot be resolved. Conventional Commits with a required, restricted scope.
const types = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"];
const scopes = ["api", "core", "examples", "server", "openspec", "docs", "skills"];

export default {
  rules: {
    "type-empty": [2, "never"],
    "type-enum": [2, "always", types],
    "type-case": [2, "always", "lower-case"],
    "scope-empty": [2, "never"],
    "scope-enum": [2, "always", scopes],
    "subject-empty": [2, "never"],
    "subject-full-stop": [2, "never", "."],
    "header-max-length": [2, "always", 100],
  },
  helpUrl: `Expected format: <type>(<scope>): <subject>   types: ${types.join(", ")}   scopes: ${scopes.join(", ")}   example: feat(api): add manifest contract`,
};
