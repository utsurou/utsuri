# Sign-in and access

[System specification](README.md) · [Screens](interface.md) · [Test setup](getting-started.md)

Use the authenticated session to identify the person. Check current
membership on every protected request, including replays. A valid login
alone grants no access to orders or reviews.

## Test identities

Load these synthetic accounts from local configuration. Store [password
hashes](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html).
Never ship a default password. Map engineering accounts to verified
GitHub user IDs independently of the change author.

| Account | Access | What to check |
| --- | --- | --- |
| `operator-a` and `peer-a` | Order access for merchant A | Both can read A's order. Each has a separate request-key scope. |
| `operator-b` | Order access for merchant B | A known A order and an unknown ID look the same to B. |
| `author` and `coauthor` | Engineering membership and review permission | Contributing to the change disqualifies both from reviewing it. |
| `reviewer` and `second-reviewer` | Engineering membership and review permission only | Independent decisions, disagreement and revocation can be tested without merchant access. |

Each test operator has one active merchant. Reject ambiguous membership
instead of choosing a merchant from the request. Change membership through
the test fixture to exercise revocation while
a session is active. Keep fixture controls out of the public HTTP API.
For a live trial, map real consenting reviewers to the relevant test roles.
Synthetic names prove no GitHub identity.

## Browser session

1. Serve `GET /login` over HTTPS. `GET /session` returns a CSRF token
   and authentication state. When signed in, include current capabilities
   and an opaque recovery scope stable for the same merchant and actor
   across logins. A signed-out response contains no account or order data.
2. Send username and password to `POST /login` with the CSRF token.
   Return `204` on success and rotate the session ID. On failure return
   `401` with the same message for an unknown user and an incorrect password.
3. Use a host-only session cookie with `Secure`, `HttpOnly`, `SameSite=Lax`
   and path `/`. Fetch a fresh token after login. Send it as
   `X-CSRF-TOKEN` on every browser write, including login and logout.
   Return `403` for a missing or invalid token on an authenticated write.
4. Configure and document a finite idle timeout. Test expiry by expiring
   the server session. On `401`, clear protected views and require sign-in.
   On a CSRF rejection, refresh session state before offering a manual retry.
   Never automatically repeat a write after authentication changes.
5. `POST /logout` invalidates the session, clears the cookie and returns
   `204`. Clear sensitive UI state. Retain only the scoped recovery marker
   for an unresolved order in this tab. [Recover it after sign-in](orders.md#recover-an-interrupted-create).

Apply `Cache-Control: no-store` to session and protected responses. Resolve
access again on browser history navigation. Reject client-supplied identity,
merchant membership, review permission and approval state.

## Authorization at the server

| Request | Required decision |
| --- | --- |
| Protected API without a valid session | `401`. A protected page leads to sign-in. |
| Create, recover or read an order | Require active merchant access. No membership returns `403`. Scope the lookup before reading. An absent or foreign order returns `404`. |
| Open, inspect, refresh, assess or import a change | Require active engineering membership. Restrict the repository to the configured source. |
| Submit a review | Require active review permission and independence under the [review rules](change-review.md#decision-rules). CI cannot act as the reviewer. |
| Withdraw a review | Only the reviewer who submitted it can withdraw it while they still have access. Removing their permission also invalidates the approval. |

A rejected write creates no order, create result or review decision.
Audit denied review attempts separately. Recheck access inside the write
transaction so a committed revocation cannot be bypassed with an old page.

Refreshing GitHub evidence can still invalidate an earlier approval.
If the refresh reveals a new head, keep the [replacement revision](change-review.md#decision-rules)
even when the stale submission returns `409`.

Implementation references include Spring Security's
[session management](https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html)
and [CSRF handling](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html),
and OWASP's [session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
