# 0013. Read-only diagnostics and conformance versioning

- Status: accepted
- Date: 2026-12-16

## Context

Diagnosing a broken installation with the ordinary boot changes it: the boot creates directories, recovers interrupted operations and rebuilds the manifest cache, and the launcher bootstraps a missing home. Importing installed code to describe it can run effects. Addon authors also need to check conformance against the SDK they publish for, and hosts and SDKs are released at different times.

## Decision

- **Host queries are answered before the boot.** `self doctor`, `self commands` and `self describe` read a bounded snapshot through `CliHomePort` reads only. No directory creation, recovery, cache refresh, telemetry, network or import. The launcher and the version guard recognise the same argv and neither bootstrap a home nor take a lease.
- **Absence of evidence is reported as such.** A check the host did not run is `unavailable`, a catalog that may miss commands is `partial`, and outputs or effects the host cannot guarantee are `unknown`.
- **The catalog has its own version** (`catalogVersion`), inside the unchanged JSON envelope. Metadata is projected field by field from an allowlist.
- **Conformance is a public SDK testing entry** (`verifyAddon`), versioned with the SDK, so an author checks against the SDK they declare. Publication is proved by a pinned matrix of published artifacts (versions and integrity) installed in a disposable consumer, never by workspace links.

## Consequences

- The catalog depends on the manifest cache: after an install or an update it can be partial until an ordinary command rebuilds it.
- The read-only argv test exists in the cli, the launcher and the version guard. The launcher runs before any package is loaded, so it cannot share the code; process tests cover each.
- A query concurrent with a write can see mixed files; it reads the pointer and journal twice and reports `SNAPSHOT_CHANGED`.
- The matrix pins must be moved when a new release is what has to be proved, and resetting the local registry removes them.

## Alternatives considered

- **Run the queries after the boot with writes switched off.** Rejected: every future boot step would have to honour the switch.
- **Import manifests to complete the catalog.** Rejected: discovery would execute addon code.
- **Network probe in `doctor`.** Deferred: it needs consent, timeouts and credential handling of its own.
