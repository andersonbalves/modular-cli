# 0008. PKCE loopback authentication with a pluggable browser

- Status: accepted (first implementation provisional, see Implementation status)
- Date: 2026-12-11

## Context

Addons call corporate services on behalf of the user through the auth broker (`AuthPort`); they never see tokens. The host therefore needs a real login flow, a place to keep tokens and a way to refresh them. A CLI is a public OAuth client (it cannot keep a client secret), and the login must be testable locally and in automated acceptance tests without a human clicking through a browser.

## Decision

1. **Authorization Code with PKCE (S256) and a loopback redirect.** `modular-cli login` generates a code verifier and challenge, listens on `http://127.0.0.1:<random port>/callback`, opens the authorization URL, validates `state` on the callback, and exchanges the code plus verifier for access and refresh tokens.
2. **The browser is a port.** Opening the authorization URL goes through a `BrowserPort` with two adapters:
   - `headless`: performs the GET itself and follows the redirect to the loopback listener. Default for development and acceptance tests against the mock server.
   - `open`: opens the system browser. Default for real identity providers.
   The flow code is identical for both; only the adapter selected by configuration changes.
3. **Tokens live in a file in the CLI home.** A `TokenStorePort` with a file adapter writes `auth/tokens.json` with mode `0600` (owner-only), written atomically (temp file + rename). The OS keychain is a future adapter behind the same port.
4. **The host refreshes, addons never see tokens.** `AuthPort.fetch` injects `Authorization`, refreshes once on expiry or 401, and fails with `AUTH/SESSION_EXPIRED` when refresh is impossible. Sessions exposed to addons carry only `userId`, `userName` and `scopes`.
5. **Local identity provider is a mock OAuth2/OIDC server in `server/compose.yaml`.** Prefer an existing open-source image with auto-approval (no login page); a spike in `auth-broker` confirms it validates PKCE. If it does not, or cannot reproduce the failure scenarios needed by acceptance tests, a minimal server is written in `server/auth-mock/`.

## Consequences

- Login, refresh, expiry and scope failures can be exercised end to end in CI with no browser.
- A file token store is readable by any process of the same OS user; this is accepted for now and documented. Moving to the keychain changes only the adapter.
- Real identity providers must allow loopback redirect URIs with any port (RFC 8252); this must be confirmed for the corporate IdP.
- `engine-host` ships an `AuthPort` that answers `AUTH/NO_SESSION` until `auth-broker` is implemented.

## Alternatives considered

- **Device Authorization Grant.** Rejected as the default: needs a second device or a manual code copy and is less common in corporate IdPs; may be added later for headless servers.
- **Personal access tokens pasted by the user.** Rejected: long-lived secrets, no scopes per session, no refresh.
- **Keychain from the start.** Rejected for now: native dependency and poor support in WSL and CI.
- **Mock server that skips PKCE.** Rejected: the verifier check is exactly the part worth testing.

## Implementation status

The `auth-broker` change implements this decision provisionally, only to give addons a working session locally and in acceptance tests:

- the identity provider configuration lives in the policy (`identity`: issuer, client id, scopes, audiences, browser adapter; root ADR 0009);
- only the `headless` browser adapter is implemented; `open` prints the URL;
- session data is decoded from token claims without signature validation, which is acceptable only against the local mock;
- `auth.fetch` sends the token only to `audiences` hosts.
- The D5 spike selected `ghcr.io/navikt/mock-oauth2-server:8.0.1`: integration tests confirmed S256 verifier enforcement, refresh, configurable claims and short token lifetimes. The mock remains a local testing service.
- Refresh re-reads tokens under the auth lock; a 401 triggers a refresh only if the stored access token is still the one rejected by the service.

The real corporate integration (system browser, ID token validation or `userinfo`, keychain) is a future change.
