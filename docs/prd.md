# Product requirements for Utsuri

[Application workflow](README.md#application-workflow) · [Screens](interface.md) · [Local setup](getting-started.md)

A merchant creates an order for ₹1,200. The server saves it, but the
browser never receives the response. The operator needs to recover that
order without placing another one. If an engineer changes **Retry**, a
reviewer needs to establish which version they tested and what happened.

**Status.** The development environment is available. The application and
the outcomes below remain unverified. Use the requirement IDs in issues,
pull requests and test reports.

## Payments

The operator must be able to distinguish a saved order, an uncertain
submission and a deliberate second purchase.

| ID | Required behavior | Evidence |
| --- | --- | --- |
| PAY-01 | An authorized operator can [create an order](orders.md#create-an-order) for Test entitlement. Show its ID, ₹1,200, Open and payment unconfirmed. | [Inspect the saved record](acceptance.md#lost-response-after-commit) and reopen the same ID after restart. |
| PAY-02 | If the response is lost, **Retry** sends the same key and values. Concurrent retries must converge on one order. | [Read the ID before retry](acceptance.md#lost-response-after-commit). Compare it with the response and [test concurrent requests](acceptance.md#order-integrity). |
| PAY-03 | After reload or session expiry, the same operator must [look up the pending key](orders.md#recover-an-interrupted-create). On a miss, offer both another lookup and manual re-entry under the same key. | [Test a dropped request and a delayed commit](acceptance.md#interrupted-order-recovery). A different account must never receive the previous form or key. |
| PAY-04 | Changing the terms under a saved key returns a conflict. **Create another order** uses a fresh key even for identical details. | [Compare both cases](acceptance.md#order-integrity). The conflict leaves the original intact. The second purchase has a different ID. |

## Praxis

An engineer submits a change with risk and rollback instructions. A
different person must be able to reproduce the result and challenge it.

| ID | Required behavior | Evidence |
| --- | --- | --- |
| PRX-01 | [Identify the change](change-review.md#review-api) by repository, pull request, pinned diff and assessment. Keep the CI checkout and trial checkout visible to the reviewer. | [Compare the revisions](acceptance.md#demonstrate-the-result). A successful run on a different commit cannot establish a pass. |
| PRX-02 | An [eligible independent reviewer](change-review.md#decision-rules) can request changes even when CI fails. Approval requires successful checks and no unresolved objections. | [Exercise competing decisions](acceptance.md#review-integrity), including self-approval and a missing check. |
| PRX-03 | Replacing the base, head or assessment starts a new revision. Preserve earlier decisions and explain why they stopped applying. | [Submit a stale review](acceptance.md#review-integrity). The new revision has zero inherited approvals. |
| PRX-04 | While Praxis is offline, keep the original GitHub review. On recovery, [import the evidence](change-review.md#github-evidence) without changing authorship. | [Import twice](acceptance.md#review-integrity). Expect one record. A merged change stays historical. |

## Shared requirements

| ID | Required behavior | Evidence |
| --- | --- | --- |
| SYS-01 | [Enforce access on the server](identity-access.md#authorization-at-the-server). Reviewing a change grants no access to merchant orders. | [Test revoked and missing permissions](acceptance.md#order-integrity) and verify no unauthorized writes. |
| SYS-02 | [Keep writes atomic](data-model.md). Preserve orders, create results and review history across restarts. | [Inspect PostgreSQL independently](data-model.md#independent-checks). Inject a failed write and check that no partial record survives. |
| SYS-03 | Serve the browser and API over HTTPS on one origin. Protect secrets and [trace a request](engineering.md#trace-one-request) across the trust boundaries. | [Test startup and access](acceptance.md#startup-and-access), including a failed trust check and a separate control request. |
| SYS-04 | Operators and reviewers can complete each form with a keyboard and distinguish pending, failed and completed actions. | [Verify keyboard access and announcements](acceptance.md#keyboard-and-status-feedback) on both workflows. |

## Acceptance and limits

Use synthetic accounts. [Report each trial](acceptance.md#report-a-result)
against the exact revision. Any failed case blocks acceptance. Missing
observations leave the relevant claim inconclusive. A successful setup
check alone says nothing about order recovery or review correctness.

An open order does not establish that a customer paid. This workflow
does not collect money or release an entitlement. Praxis records review
evidence. GitHub controls merges.
