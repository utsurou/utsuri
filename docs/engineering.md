# System architecture

[System specification](README.md) · [Order API](orders.md) · [Change review](change-review.md) · [Verification](acceptance.md)

The design uses a single **Java 21** and **Spring Boot** application with
a **React** interface and **PostgreSQL**. The application serves both browser
workflows on the same origin. They share infrastructure and enforce separate
permissions.

Start with the [screen flows](interface.md), [identity checks](identity-access.md)
and [database constraints](data-model.md). The [local setup](getting-started.md)
defines the expected build, environment and CI evidence.

```mermaid
flowchart LR
    M["Merchant browser"] --> UI["React"]
    R["Reviewer browser"] --> UI
    subgraph App["Spring Boot"]
        S["Session and CSRF checks"]
        P["Payments"]
        X["Praxis"]
        S -->|Merchant authorization| P
        S -->|Review authorization| X
    end
    UI -->|Same-origin HTTP| S
    P -->|Order and create result| DB[("PostgreSQL")]
    X -->|Revision and decision| DB
    G["GitHub PR, review and CI run"] -.->|Original evidence| X
```

## Request boundaries

| Boundary | Required behavior | Evidence |
| --- | --- | --- |
| Browser to application | React retains the submitted values and request key during a retry. **Fetch** sends the session and CSRF token on browser writes. | Compare the two request bodies and keys in a redacted browser trace. |
| Authentication to authorization | **Spring Security** derives the actor from the session. Check merchant access and reviewer eligibility independently. | **MockMvc** results and separate browser sessions show which reads and writes are denied. |
| Payments to storage | A **Spring MVC** handler passes the request to Payments. A transaction commits the order and its create result together. | Run concurrent requests with **JUnit** against PostgreSQL. Read the committed state through a second connection. |
| Praxis to storage | Bind each decision to an immutable revision. Check eligibility and the current revision when saving the decision. | Compare the stored revision, reviewer and decision with the original GitHub record and CI run. |

Keep order writes in Payments and review writes in Praxis. Use foreign keys
and transactional updates to prevent a late decision from authorizing a
different revision. A reviewer’s access to a diff confers no merchant access.

## Runtime and persistence

The runtime contract calls for the **Maven Wrapper**, versioned database
migrations and **Docker Compose** with a [named PostgreSQL volume](https://docs.docker.com/reference/compose-file/volumes/).
The build must package the React interface with the application. Record
dependency versions, the migration version and the commit tested by
**GitHub Actions** so a clean run can be compared with a restart.

## Trace one request

Use a synthetic order and a second, unrelated request. Capture only
redacted evidence. The goal is to locate a failure even if it happened
once while the other request succeeded.

| Boundary | What to record | Failure check |
| --- | --- | --- |
| Name and TCP | Resolve `localhost`, record the address and connection to port 8443. Note whether resolution used the hosts file or DNS. | Stop the app. Confirm no request reached the handler. |
| HTTPS | [Terminate TLS in Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html). Inspect hostname, certificate chain, validity and negotiated TLS version in the browser. | An untrusted certificate blocks the request. Never disable verification to pass the test. |
| HTTP and session | Generate a server request ID per attempt. Return it as `X-Request-ID` and record the access decision. | Remove the CSRF token. Confirm denial and no business writes. |
| Database | Use **psql** to compare application, migration and verification roles. Inspect the order and saved result independently. | A read-only verifier cannot write. An application role cannot alter the schema. |
| GitHub | Read the configured repository over HTTPS with bounded timeouts. Record the PR, observed head and run attempt. | Interrupt the read. Keep history visible and withhold current approval. |

## Diagnose a lost response

Write structured events with UTC time, request ID, build SHA, route
template, method, status, elapsed time, authorization outcome and commit,
rollback or unknown outcome. For a successful create or replay, include
the same opaque order reference and distinguish `created` from `replayed`.
Keep these references in restricted logs. A retry has a **new request ID**
but should refer to the **same order**. Record an approval denial with its
revision and reason. Preserve the separate database audit record.

Exclude passwords, keys, cookies, authorization headers, tokens, raw
request bodies and customer details. Check the captured output for test
secrets before sharing it. See [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

If a response disappears, compare the browser trace, application event
and database state. A logged success alone cannot prove persistence. If
the database is unavailable, keep the outcome unknown and retry only
with the original key.

## Source layout

| Path | Responsibility |
| --- | --- |
| [`src/main/java/`](../src/main/java/README.md) | Session checks, HTTP handlers, order transactions and review decisions |
| [`web/`](../web/README.md) | Order entry, status, retry and revision history |
| [`src/test/java/`](../src/test/java/README.md) | Request, authorization and persistence tests |

These paths currently contain design notes. Build, migration and startup
commands are unverified.
