# Distribution, trust and consent

Specs: [addon-installation](../../../../openspec/specs/addon-installation/spec.md), [addon-policy](../../../../openspec/specs/addon-policy/spec.md).

## package.json

```json
{
  "type": "module",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "files": ["dist"],
  "peerDependencies": {
    "@modular-cli/sdk": "^0.1.0",
    "@modular-cli/tui-components": "^0.1.0",
    "ink": "^8.0.0",
    "react": "^19.3.1"
  }
}
```

Against `-dev` hosts, `^0.1.0` installs nowhere (`NO_COMPATIBLE_VERSION`: a prerelease SDK does not satisfy it). Use `>=0.1.0-0 <0.2.0`.

The same packages, at exact development versions, go in `devDependencies`.

- **Peer on the SDK.** The CLI installs the highest version whose `peerDependencies["@modular-cli/sdk"]` accepts its own SDK, else fails with `CONFLICT/NO_COMPATIBLE_VERSION` (REQ-INST-03). A new `apiVersion` is a separate, breaking step (REQ-ADDON-03).
- **Peers are not installed** (`--legacy-peer-deps`): the host supplies `sdk`, `tui-components`, `react`, `ink` (REQ-DISC-09). Anything else the addon imports must be in `dependencies`.
- **No install scripts.** npm runs with `--ignore-scripts`; a dependency that needs `postinstall` works only if an official catalog entry allowlists it (REQ-INST-06). Prefer dependencies without native builds.
- **Publish built output**; the host does not compile.

## Sources and trust (REQ-INST-01, REQ-POL-02, 03)

Users install a package name (with range or tag) or a `.tgz`; directories are rejected.

The catalog, trusted registries and permission ceilings are compiled into the CLI. `official` requires a catalog entry **and** a trusted registry; everything else, tarballs included, is `community`. Becoming official, or getting `auth`, means a change to the CLI's policy.

## Consent and updates (REQ-INST-07, 09)

The user sees package, version, tier, origin and declared versus effective permissions. Headless community installs need `--trust` and `--grant-env`, else `AUTH/CONSENT_REQUIRED`. A permission added in a new version needs new consent, so add permissions deliberately.
