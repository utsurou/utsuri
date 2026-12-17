# Merchant and review screens

[System specification](README.md) · [Access rules](identity-access.md) · [Verification protocol](acceptance.md)

These wireframes illustrate the required actions and states. Identifiers
are examples. Both workflows use the same application. Show navigation
only for the signed-in user's permissions. Enforce access again on the server.

## Sign in

At `/login`, label the username and password fields. After sign-in, return
to the requested local page if authorized. Otherwise show the permitted
destinations. Keep **Sign out** available. Show an access error without
exposing another account's data.

## Payments

```text
New order                                      /merchant/orders/new
Description   [ Test entitlement             ]
Amount (INR)  [ 1200.00                      ]
[ Create order ]

When the response is lost
We couldn't confirm whether your order was saved.
[ Retry ]

Order details                                  /merchant/orders/{id}
Order ID       <order-id>
Description    Test entitlement
Amount         ₹1,200
Order status   Open
Payment        Unconfirmed
[ Create another order ]
```

**Open** means the order is saved. It gives no permission to deliver the
item. A fresh visit with no pending key starts with an empty form. Show
**Saving order** and prevent a second click while the request is pending.
Use controlled React inputs to preserve the submitted values. In browser
DevTools, compare the original request and retry before redacting the trace.

After a refresh, show **Checking for your order** while the same operator
[looks up the pending key](orders.md#recover-an-interrupted-create).
On a `404`, show both actions.

```text
Your order may still be saving.
[ Check again ]  [ Re-enter details ]
```

**Check again** only reads the result. **Re-enter details** opens the
amount and description fields for the same purchase. Show the values
for confirmation before **Retry** sends them under the pending key.
Keep **Check again** available. Do not offer a new purchase while the
outcome is uncertain.

If the lookup fails, offer another lookup. On a conflict, show
**The original details differ** and let the operator check the saved
order. On a failed detail read keep the recovery marker and offer another
read. Never show an empty form as proof that no order exists.

## Praxis

```text
Changes                                        /praxis/changes
Repository     <configured repository>
Pull request   [ number                      ]
Risk           [ What could go wrong?        ]
Rollback       [ How to undo the change      ]
[ Open change ]

Review change                                  /praxis/changes/{id}
PR             <repository and number>        [ View diff ]
Current head   B                              [ Refresh evidence ]
Base commit    <base SHA>
Assessment     <risk and rollback>            [ Update assessment ]
Required CI    Build passed   Database passed   Browser passed
Evidence       <tested commit and run link>
Review         Awaiting independent review
Steps          [ How you checked this revision  ]
Observed       [ What you saw                   ]
[ Approve ]    [ Request changes ]

History        Revision   Decision       Effect
               A          Approved       Superseded
GitHub review  [ review ID ]              [ Import review ]
My decision    [ withdrawal reason ]      [ Withdraw ]
```

For an order change, include the trial commit and redacted report
reference in **Steps**. If the trial ran on A and the current head is B,
repeat it on B before approving, even if CI passed on B.

| State | What the reviewer sees |
| --- | --- |
| No changes recorded | Empty list and **Open change**. After saving, show a link to the review page. |
| Loading or GitHub unavailable | Show the last observation time and **Evidence unavailable** when refresh fails. Keep history readable. Disable decisions until current identity and revision are known. |
| Change open | Show authors, coauthors, risk, rollback, full commit ID, checks, reproduction steps and results. Link the original PR, diff, run and imported reviews. |
| Ineligible viewer or incomplete tests | Explain which condition prevents approval. An eligible reviewer may request changes on a confirmed current revision even while CI is pending. |
| Review submitted | Show reviewer, time, revision and decision. Offer **Withdraw** on the reviewer's own active decision. Show unresolved objections separately from approvals. |
| Revision changed during review | Keep the pinned diff and decision in history. Show when Praxis observed the replacement and why the old approval stopped applying. Reopen the risk and rollback fields for the new revision. Require a fresh view before another decision. |
| Closed or merged PR | Show **Archived**. Allow importing the original review. Hide decision controls. Label unavailable historical details as unknown. |

An imported review must distinguish the original reviewer and review time
from the importer and import time. See [decision rules](change-review.md#decision-rules).

## Check the interaction

Exercise both forms with the keyboard. Give each field a visible label.
Move focus to the first invalid field, preserve valid inputs and announce
pending, failure and success messages. Describe each status in words.
See [W3C form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/).

Ask someone unfamiliar with the fixture to recover the order and explain
**Open**. Then ask a reviewer which revision can be approved and why.
Record any mistaken action, assistance or missing evidence alongside the
revision tested. Repeat the affected check after changing the interface.
