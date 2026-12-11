# Proposal

## Why

Addons that call corporate services need the user's session, and until now `AuthPort` only answers `AUTH/NO_SESSION`. A first, deliberately simple broker lets addons such as `addon-devin` work end to end locally and in acceptance tests, while the real corporate identity integration is designed later.

## What Changes

- Add an `identity` section to the policy: `issuer`, `clientId`, requested `scopes` and `audiences` (hosts allowed to receive the user's token).
- Add a small `auth-manager` module with `login`, `logout` and `auth status`.
- Implement login as Authorization Code with PKCE (S256) and a loopback redirect on `127.0.0.1` with a random port, through a `BrowserPort`. Only the `headless` adapter (follows the redirect itself) is implemented; the `open` adapter is a stub that prints the URL.
- Store tokens in `auth/tokens.json` (0600, atomic writes) behind a `TokenStorePort`.
- Implement `AuthPort` in the engine: session from token claims, scope checks, one refresh on expiry or 401, and `fetch` that injects `Authorization` only for `audiences` hosts.
- Add a mock OAuth2/OIDC server with auto-approval to `server/compose.yaml`, after a short spike confirming it validates PKCE; a minimal own mock is the fallback.
- Make `addon-devin` work end to end against an HTTP stub that accepts tokens from the mock.
- Mark root ADR 0008 as implemented provisionally (headless adapter only).

## Capabilities

### New Capabilities

- `user-authentication`: how the user logs in and out, how tokens are stored and refreshed, and what `auth status` reports.

### Modified Capabilities

- `addon-execution`: REQ-EXEC-05 changes from "always `NO_SESSION`" to the real broker behavior (capability introduced by `engine-host`).
- `addon-policy`: REQ-POL-02 gains the `identity` section (capability introduced by `engine-host`).

## Impact

- **Projects and packages:** `app/core`: `packages/engine` (broker, PKCE, loopback listener, token store, browser adapters), `packages/modules/auth-manager` (new), `packages/cli` (policy `identity` for embedded, development and test policies), `acceptance/`. `app/addons-examples/packages/devin`. `server/compose.yaml`.
- **Public contracts:** none; `AuthPort` keeps the shape from `sdk-foundation`. `AUTH/HOST_NOT_ALLOWED` is added to the engine's codes (not SDK-owned).
- **CLI home:** first writer of `auth/tokens.json`; lock `auth`.
- **Risk level:** critical (credentials), mitigated by scope: local mock only, no real IdP yet.
- **Non-goals:** real corporate IdP, `open` browser adapter, device flow, OS keychain, server-side revocation, multiple identities or IdPs, token for the npm registry.
- **ADRs and docs:** root ADR 0008 status note; `GLOSSARY.md` gains *Identity provider*, *Audience*; `ROADMAP.md` status.
- **References:** GLOSSARY.md (Auth broker, Token store, Policy); root ADRs 0008, 0009; `sdk-foundation` REQ-PORT-07..09.
