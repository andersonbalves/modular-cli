# Login

Authorization Code with PKCE and a loopback callback. See the [change specification](../../../../../../../../openspec/changes/auth-broker/specs/user-authentication/spec.md) and [flow](flow.mmd).

| Requirement | Evidence |
| --- | --- |
| REQ-AUTH-01 | `login.flow.test.ts`, `auth.test.ts` |
| REQ-AUTH-02 | `login.flow.test.ts`, `auth-loopback.test.ts`, `auth-browser.test.ts` |
| REQ-AUTH-03 | `token-store.test.ts`; the injected save operation acquires the auth lock |

The listener is loaded dynamically. Its lifecycle belongs to the flow, including cancellation and failures.
