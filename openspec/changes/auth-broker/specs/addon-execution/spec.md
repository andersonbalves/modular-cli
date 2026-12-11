# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-EXEC-05 Authentication port before the broker
`AuthPort` SHALL resolve `AUTH/CAPABILITY_DENIED` for every method when the addon lacks the `auth` permission. Otherwise it SHALL use the stored session: `getSession` returns the session or null; `requireSession` and `withSession` resolve `AUTH/NO_SESSION` without a session and `AUTH/INSUFFICIENT_SCOPES` with missing scopes; `fetch` injects the access token only for audience hosts and resolves `AUTH/HOST_NOT_ALLOWED` for any other host.

#### Scenario: Granted with a session
- **WHEN** an official addon with `auth` calls `requireSession()` after the user logged in
- **THEN** it resolves `Ok` with `userId`, `userName` and `scopes` from the token claims

#### Scenario: Granted but no session
- **WHEN** an official addon with `auth` calls `requireSession()` and the user never logged in
- **THEN** it resolves `Err` `AUTH/NO_SESSION` with the hint to run `modular-cli login`

#### Scenario: Host outside the audiences
- **WHEN** an addon calls `auth.fetch("https://example.org/x")` and `example.org` is not an audience
- **THEN** it resolves `Err` `AUTH/HOST_NOT_ALLOWED` naming the host, and no request is sent

#### Scenario: Token reaches the audience host
- **WHEN** an addon calls `auth.fetch` to an audience host
- **THEN** the request carries `Authorization: Bearer <access token>` and the response is returned as `Ok` whatever its status
