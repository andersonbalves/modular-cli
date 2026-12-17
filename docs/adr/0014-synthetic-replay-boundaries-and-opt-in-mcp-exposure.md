# 0014. Synthetic replay boundaries and opt-in MCP exposure

- Status: accepted
- Date: 2026-12-16

## Context

A change in an installation decision or in the effects it requests is hard to reproduce against a real registry, locks and CLI home. Recording real executions would capture environments and credentials. Separately, the host catalog (ADR 0013) may be enough metadata to offer queries to a local agent, but metadata does not grant permission, and host queries carry no addon Grant or Consent.

## Decision

- **Replay is synthetic only.** A versioned, hand-written fixture holds the inputs, the port responses, the clock, the IDs and the expected effects and result. The decoder is an allowlist and refuses anything that looks like a credential before the flow runs. Nothing records a live execution.
- **The transaction effects are a required port** (`LifecycleStorePort`: lock, journal, staging, cleanup), built by the engine's composition root. There is no default, so an installation replay cannot fall back to the file system, and the lazy composition gate covers the installation flows. The update flow still locks, recovers and stages with the adapters directly.
- **MCP exposure is an explicit development entry over stdio.** Only reviewed host queries with strict input and output schemas, intersected with the catalog's declared origin, effect and output. Arguments map to typed queries, never to a command line.
- **The prototype owns its permission.** A grants file names the allowed tools and is read on every request; missing, unreadable or malformed grants nothing. The host still validates the policy on each query.
- **Neither tool ships.** Both live in `app/core/experimental/`, a private project outside every published package.

## Consequences

- A new installation effect must go through a port, or the replay reaches it for real; the replay tests trap file, process and network access to show it.
- The harness imports the engine's build output, so it needs `pnpm run build` and follows internal changes.
- The grants file is a local opt-in, not an authorization model: whoever can write it can grant. A distributed server would need host-owned consent.
- Catalog results carry text written by installed addons; an agent must treat it as data.

## Alternatives considered

- **Record real installations.** Rejected: credential and environment capture.
- **Mock the adapter modules in tests instead of adding a port.** Rejected: a missed mock would run the real effect.
- **Put MCP permissions in the addon policy.** Rejected for a prototype: it changes a shipped schema.
- **Expose every catalog command marked read-only, or addon commands.** Rejected: the host cannot guarantee their effects.
