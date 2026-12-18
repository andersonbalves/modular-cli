#!/usr/bin/env bash
# REQ-DEV-01: each project installs, builds and passes its check from a bare copy of its own
# directory (no node_modules, no sibling projects), using only its lockfile and the registries.
# REQ-DEV-02: this proves the committed state, so it runs unlinked: with a development link active
# the working tree holds `link:` overrides that a bare copy cannot resolve, and it refuses.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
projects=("$@")
[[ $# -eq 0 ]] && projects=(api core addons-examples)

if [[ -f "$root/.user/dev-link.json" ]]; then
  echo "verify-isolation: development links are active (.user/dev-link.json); run 'task dev:unlink' first." >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

for project in "${projects[@]}"; do
  echo "== $project: copying to an empty location"
  dest="$work/$project"
  mkdir -p "$dest"
  tar -C "$root/app/$project" --exclude=node_modules --exclude=dist --exclude=coverage --exclude=.scratch -cf - . | tar -C "$dest" -xf -
  (
    cd "$dest"
    node scripts/require-registry.ts
    pnpm install --frozen-lockfile
    pnpm run build
    pnpm run check
  )
  echo "== $project: ok"
done
