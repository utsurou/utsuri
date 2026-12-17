# PostgreSQL records and transactions

[Order API](orders.md) · [Review API](change-review.md) · [Verification protocol](acceptance.md)

The database must answer two questions independently of the UI. Which
order did a request create? Which revision did a reviewer approve? The
names below describe logical records. Migrations may use different names
if the same invariants can be checked.

```mermaid
erDiagram
    ACCOUNT ||--o{ MERCHANT_ACCESS : holds
    MERCHANT ||--o{ MERCHANT_ACCESS : grants
    MERCHANT_ACCESS ||--o{ ORDERS : creates
    ORDERS ||--|| CREATE_RESULT : returns
    ACCOUNT ||--o| ENGINEERING_ACCESS : holds
    CHANGE ||--|{ REVISION : tracks
    REVISION ||--o{ EVIDENCE : has
    REVISION ||--o{ DECISION : receives
    ACCOUNT ||--o{ DECISION : signs
    DECISION ||--o| IMPORT_RECORD : originates
```

## Order transaction

| Record | Constraints |
| --- | --- |
| Merchant access | Unique merchant and actor pair, active flag. Retain references after revocation. |
| Orders | Unique order ID, owning pair, integer paise, INR, trimmed description, `open` status and creation time. Keep original terms immutable. |
| Create result | Non-null merchant, actor and key with a [composite unique constraint](https://www.postgresql.org/docs/current/ddl-constraints.html). A unique order reference must match the same merchant and actor. Preserve the response status and order ID. |

1. Validate input, authenticate and lock the relevant membership for the
   write. Look up the scoped key. A matching result returns the stored ID.
   Changed terms return a conflict without changing either row.
2. For a new key, insert the order and result in **one transaction**. Return
   `201` only after commit. Any failure between inserts rolls back both.
3. If two transactions race, let uniqueness choose the winner. Roll back
   the losing transaction, including its tentative order. Read the committed
   winner in a fresh transaction, recheck access and compare the terms.
   Only treat a conflict on the scoped key as a replay. Other database
   errors cannot establish success. See [PostgreSQL isolation](https://www.postgresql.org/docs/current/transaction-iso.html).

A lost database connection during commit leaves the outcome uncertain.
Resolve it with the same key. Never delete the saved result on a browser
timeout, logout or restart.

## Review transaction

| Record | Constraints |
| --- | --- |
| Engineering access | Account, unique verified GitHub user ID, active membership and review permission. Keep a dated record of grants and revocations. |
| Change | Unique repository ID and PR number. Reference the current revision of this change only. |
| Revision | Immutable change ID, sequence, base and head SHAs, pinned diff reference and known contributors. Append later disclosures. Give every observed replacement a fresh sequence. |
| Assessment | One immutable risk and rollback record per assessed revision, with actor and time. Changed terms require a new revision. |
| Evidence | Revision, source, observation time, actual tested SHA, workflow, run ID, attempt, required job results, review references and reproduction evidence. Preserve earlier observations. |
| Decision | ID, revision, reviewer, action, time and evidence reference. Approval requires matching revision evidence. Append withdrawals and invalidations with their reason and observation time, linked to the affected decision. |
| Import record | Unique repository ID and GitHub review ID. Preserve source author, time and commit separately from importer and import time. Record subsequent dismissal without another approval. |
| Denied attempt | Time, actor if known, request ID, intended revision and reason. Store independently of a rejected business transaction. |

Fetch GitHub evidence outside the database transaction. Lock the change,
recheck local revision and access, then record the evidence and decision
together. Serialize revision replacement and review against the same
change. A [stale or disputed review](change-review.md#decision-rules)
retains its history. Each time a reviewer opens the change, check whether
the approval still applies.

When a refresh reveals a replacement, commit the new revision and retire
the earlier approval together. Reject a stale submission without rolling
back that refresh. The rejected submission adds no decision.

Use a unique submission key per actor, operation and change for review
writes. Preserve the original input and result so concurrent retries cannot
produce two decisions. A replay returns the original receipt. Check the
current review state separately to see whether that decision still applies.

On revocation or discovery that a reviewer contributed, invalidate affected
approvals in the same transaction as the access or attribution change.
An import must check the full permission history since the original review.
If that history is missing, keep the import as evidence only. Restoring
review permission must never reactivate an old approval.

## Independent checks

- Run migrations on an empty database, restart on the same volume and
  verify the schema version and fixture counts. Never reset data on startup.
- Through a read-only connection, count all orders and results for the
  isolated merchant. Join the saved result to its order on merchant, actor
  and ID. Compare the values with the browser before and after retry.
- List decisions by revision and compare original review IDs, times and
  run attempts with GitHub. Verify denial records separately. A zero
  approval count alone cannot distinguish correct rejection from lost history.
