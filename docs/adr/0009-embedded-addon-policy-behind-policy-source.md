# 0009. Embedded addon policy behind a policy source port

- Status: accepted
- Date: 2026-12-11

## Context

Addons declare permissions (`auth`, `env`) in their manifest, and the host decides what they actually get. The decision depends on which packages are official, which registries can vouch for them, whether community addons are allowed at all, and how far each addon may go. If any of these inputs lived in a file the user edits (`config.yaml`), a user, or a script running as the user, could turn any package into an official one by adding a trusted registry, and receive every permission it declares. In the long run these rules should come from a corporate server; for now there is no server.

## Decision

1. **One policy, owned by the CLI release.** The policy is data with:
   - the module list (package name, permission ceiling);
   - the catalog: official and built-in packages (name, label, category, summary, `builtin`, permission ceiling, and `installScripts`: the packages whose npm install scripts may run for that addon, which are otherwise always disabled; see core ADR 0002);
   - trusted registry hosts;
   - `allowAddonInstall` and `allowCommunityAddons`;
   - the community permission ceiling, which never includes `auth`.
2. **The engine reads it through a `PolicySourcePort`.** The `cli` package wires an *embedded* adapter that returns the policy compiled into the release. The engine validates whatever the source returns, so a future *remote* adapter (server, with local cache and signature verification) gets the same checks. No file in the CLI home, environment variable or flag changes the policy.
3. **Trust tier is computed on every run, never stored:** `builtin` for modules and built-in catalog addons; `official` for catalog packages installed from the registry whose lockfile `resolved` host is trusted; `community` otherwise (including catalog packages from tarballs or untrusted registries).
4. **Effective permissions = declared ∩ ceiling ∩ grant.**
   - `builtin` and `official`: declared ∩ catalog ceiling, no user grant needed. Declarations above the ceiling are denied and audited.
   - `community`: declared ∩ community ceiling ∩ the user's grant, recorded in `state/addons.json` at install. `auth` is therefore never available to community addons.
   - `tarball` origin never receives `auth`.
   Development directories (`MODULAR_CLI_DEV_ADDONS`) are community sources without grants, and are ignored with a warning when `allowCommunityAddons` is false; installed community addons are then skipped with a warning too.
5. **Modules are identified by the policy, not by name alone.** Only packages from the module list loaded from the CLI release receive the module context; a same-named package in the addon home is a community addon.

## Consequences

- Changing which addons are official, their ceilings or the trusted registries requires a CLI release until the remote adapter exists.
- `config.yaml` holds only preferences, so it is safe to share and edit.
- Official addons can no longer obtain permissions beyond what the catalog allows, even if they declare them.
- The remote adapter is a contained change: a new `PolicySourcePort` implementation plus caching and signature rules, decided in its own change.

## Alternatives considered

- **Policy in `config.yaml` (as an editable file).** Rejected: lets the user raise privileges.
- **Block community addons entirely.** Rejected for now: prevents teams from sharing addons before they are in the catalog; development directories would be the only path.
- **Community addons with zero permissions and no grant.** Rejected for now: too restrictive for addons that only need a few environment variables; the user grant limited by the community ceiling keeps `auth` closed.
- **Remote policy from the start.** Deferred: no server yet.
