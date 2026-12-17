# Order recovery and change verification

[Utsuri](../README.md) · [Product requirements](prd.md) · [Preview the screens](interface.md) · [Local setup](getting-started.md)

## Application workflow

An operator clicks **Create order**. The server saves the order, but the
browser gets no reply. Can the operator retry safely? If an engineer changes
the retry logic, how can a reviewer tell whether the fix works?

Utsuri is designed as one application. **Payments** records the order.
[**Praxis**](../README.md#where-praxis-came-from) records the evidence and
decision for the change. This walkthrough describes expected behavior.
There is no runnable build yet.

```mermaid
flowchart TD
    Login["Sign in"]
    Access["Check permissions"]
    Create["Payments · Create order"]
    Save["Save order and key in PostgreSQL"]
    Received{"ID received?"}
    Retry["Retry with the same key and values"]
    Recover["Return the saved order ID"]
    Details["Open order details"]
    Trial["Verify one order on the tested commit"]
    Change["Praxis · Submit a change to Retry"]
    Checks["Independent review of GitHub diff and CI"]
    Review{"Decision?"}
    Revise["Correct the change"]
    Approved["Record approval for this revision"]
    Stale["Keep history and clear approval"]
    Compare["Match the tested commit to the review"]

    Login --> Access
    Access -->|Merchant| Create
    Create --> Save
    Save --> Received
    Received -->|Yes| Details
    Received -->|No| Retry
    Retry --> Recover
    Recover --> Details
    Details -.->|Test only| Trial
    Access -->|Engineering| Change
    Change --> Checks
    Checks --> Review
    Review -->|Request changes| Revise
    Revise --> Change
    Review -->|Approve| Approved
    Approved -->|Revision changes| Stale
    Stale --> Change
    Trial -.->|Test evidence| Compare
    Approved -.->|Decision| Compare
```

The dotted arrows show how to check a change with synthetic accounts
and redacted results. A merchant order does not start a code review.
Both workflows store their records in PostgreSQL.

## Payments

1. Sign in as a test operator. Enter **₹1,200** for **Test entitlement**.
   During the [lost response trial](acceptance.md#lost-response-after-commit),
   let the server commit the order and suppress its reply to the browser.
2. **Before retrying**, read the saved ID through a separate database
   connection. Select **Retry**. The same key and values must return that
   ID. Count all orders for this test merchant. There must still be one.
3. Restart the application and reopen the order. **Open** means the order
   was saved. Payment remains unconfirmed. This workflow neither collects
   payment nor releases an item.

After a reload or session expiry, the same operator must first
[look up the pending key](orders.md#recover-an-interrupted-create).
A missing result can mean the first write is still in progress or never
arrived. Choose **Check again** to repeat the lookup or **Re-enter details**
to confirm the original values and retry with the saved key. Changing the
amount under a committed key returns `409`. For an intentional second
purchase, use a fresh key and expect a different ID.

## Praxis

An engineer opens a change to the retry logic with the GitHub pull request,
risk and rollback instructions. An independent reviewer checks the pinned
diff, repeats the trial and compares it with the required CI results.
Review access alone does not let the reviewer read merchant orders.
The trial uses separate [test credentials](identity-access.md#test-identities).

- **Request changes** if the retry creates another order. The author
  corrects the change and submits a new revision for review.
- **Approve** after checking the current revision, its assessment and
  successful CI results. Authors and coauthors cannot approve their own
  change. Any unresolved objection keeps the change blocked. Only the
  reviewer who objected can withdraw it or replace it with an approval.
- **Review again** when the base or head commit changes, or someone
  changes the risk or rollback instructions. Keep the original decision
  in history. The replacement starts with zero approvals.

If Praxis is offline, keep the independent GitHub review and CI evidence.
[Check the original review](change-review.md#github-evidence) when Praxis
returns. The importer does not become the reviewer. A review imported
from a merged pull request belongs in history only.

## Check the result

The request key identifies a retry. The commit identifies the code tested.
Compare the order trial commit, the actual CI checkout and the PR head.
Record the Praxis build separately. Matching commits identify the evidence
to inspect. The observed order count and review decision determine the result.

For example, suppose the order trial and CI pass on commit A. The author
then pushes B. The order should still open under its original ID. A's review
stays on A. B needs its own checks and independent decision.

| To investigate | Read | Verify |
| --- | --- | --- |
| Startup, network or access failures | [Architecture](engineering.md) and [access rules](identity-access.md) | [Startup and access](acceptance.md#startup-and-access) |
| A missing or duplicate order | [Order API](orders.md) and [order transaction](data-model.md#order-transaction) | [Interrupted recovery](acceptance.md#interrupted-order-recovery) and [order integrity](acceptance.md#order-integrity) |
| An approval on the wrong revision | [Review API](change-review.md) and [review transaction](data-model.md#review-transaction) | [Review integrity](acceptance.md#review-integrity) |
| Whether both workflows passed together | [Demonstration](acceptance.md#demonstrate-the-result) | [Evidence and verdict](acceptance.md#report-a-result) |
