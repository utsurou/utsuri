# Verification protocol

[System specification](README.md) · [Architecture](engineering.md) · [Order API](orders.md) · [Change review](change-review.md)

**Unverified.** No application build is available. The values
below are acceptance criteria. They do not describe observed performance.

A revision meets the specification when every required case below passes
on that revision. Record a failure for any violated condition. Mark a
skipped case, a missing observation or an invalid setup **inconclusive**.
One failure blocks a passing result even if every other case succeeds.

## Demonstrate the result

From a clean checkout, have a person who did not implement
the change follow the [setup instructions](getting-started.md). Test the
order form on the exact commit under review. In Praxis, compare that SHA
with the actual CI checkout and the review. Then replace the commit and
verify that the original decision remains visible without authorizing the
replacement. Keep the original trial evidence before changing the head.

Repeat the applicable checks against the integrated build if it has a
different SHA. Record both revisions separately. Never use one run to
claim success on another revision. Each replacement, outage or revocation
trial starts from a fresh known state.

Use one record to connect the [two workflows](README.md#application-workflow).
Collect the following observations during the trial. Redact credentials,
request keys and customer data before sharing the record.

| Compare | Evidence | What would disprove the result |
| --- | --- | --- |
| Order before and after retry | ID and counts from PostgreSQL, ID returned to the browser, equality of the request key and body, detail page after restart | A different ID or an extra order, even if the screen looks right |
| Tested change and review | PR number, pinned base and head, actual CI checkout, order trial commit, required job results and the reviewer's decision | CI tested a different commit, the trial failed or a contributor approved their own work |
| Replacement and original | Original decision, reason and observation time for its invalidation, active decisions on the replacement | An inherited approval, missing history or a changed order caused by a review action |

Keep the independently inspected Praxis build ID with the record. A test
of the order screen on A can run against a reviewer application built
from P. Comparing P to the PR head cannot establish which order code ran.

## Test conditions

- Use an isolated test database and synthetic accounts. Start each independent
  order trial with an empty test merchant, a signed-in operator and a fresh
  request key. Keep a second merchant and a reviewer without merchant access
  available for permission checks.
- Record the exact commit, environment, dependency and migration versions,
  CI run and inputs. Confirm the build serves the React page and the
  migrations apply to a clean database. Keep the database volume across
  restarts.
- Use a separate database connection to record order IDs, order count and
  saved create results. Count **all orders for the isolated merchant** as well
  as records under the original key. A retry that accidentally sends a new
  key can create a duplicate invisible to a key-only lookup.

## Startup and access

| Trial | Pass condition |
| --- | --- |
| Start with a clean database, restart twice and inspect the schema | One schema version, no duplicate fixture identities, React served over HTTPS and the saved records still readable |
| Force a migration failure in a disposable database | No application traffic accepted. A redacted error identifies the failed migration. |
| Sign in as an unknown user, then use a wrong password | Both return the same `401` response without revealing account existence |
| Sign in, sign out and replay the old session | The session ID changes on login. The old session cannot read protected data or write. No protected content returns through browser history. |
| Trace a request and an unrelated control | Follow the [network and database checks](engineering.md#trace-one-request). The two request IDs differ. A failed trust check never reaches the handler. |
| Inspect logs and reports using synthetic credentials | No raw credentials, request keys, session tokens or customer content. Read-only access cannot modify records. |

## Lost response after commit

1. Install a one-time [Playwright route](https://playwright.dev/docs/api/class-route)
   for the first `POST /orders` before clicking **Create order**. Allow
   subsequent requests through.
2. Submit the [₹1,200 fixture](orders.md#create-an-order). Forward the request,
   retain its key in memory and wait for the server’s `201`. Suppress delivery to the
   browser. Check that **Retry** is available.
3. **Before retrying**, query PostgreSQL. Expect exactly one order and its
   matching create result. Record the order ID. After a confirmed `201`,
   zero orders, multiple orders or a missing or mismatched result **fail**
   the persistence check. Stop the trial. If the test dropped the request
   before it reached the server, the lost-response trial is **inconclusive**.
4. Select **Retry**. Compare the request body and key with the originals.
   Expect `201`, the recorded ID, the original detail page and **zero new
   orders or create results**.
5. Restart the application without resetting storage. Reopen the detail URL
   directly. The ID, description, `120000` paise, `INR` and `open` must match
   PostgreSQL. The page must show **₹1,200** and **Open**.

**Resource observations.** During the trial, watch the Spring Boot process
with `top` or Task Manager. In a second terminal, run `docker compose stats db`
from the repository root for the local PostgreSQL container. Record the
environment and the CPU and memory readings for each during the retry.
If the retry finishes between samples, record that the sample missed it.
These readings help diagnose delays. Use the saved ID and row counts to
judge recovery.

## Interrupted order recovery

Start after step 3 for post-commit cases. For delayed writes, validation,
unavailable storage and rollback, arrange the fault before submission.
Inspect network traffic, the independent database connection and the
actual [screen state](interface.md#payments).

| Interruption | Pass condition |
| --- | --- |
| Reload this tab before retrying | Lookup with the original key returns the saved ID. No second create is sent. |
| Expire the session before retrying | Sign-in as the original operator recovers the ID. Sign-in as a peer or another merchant sends no previous key and shows no previous draft. |
| Drop the first create before it reaches the server. Reload and confirm a `404`. | Verify zero orders. **Check again** sends only a lookup. Choose **Re-enter details** and confirm the original values. No create occurs until **Retry**. Verify the original key, one order, one result and the returned ID. |
| Pause the first create before its insert. Reload and confirm a `404`. | Choose **Re-enter details** and submit **Retry** with the original values and key. Release the paused request once the retry has started. Both requests resolve to the same ID. Exactly one order and one saved result remain. |
| After a lookup miss, commit the delayed original before the operator retries with a different amount. | The retry returns `409`. The marker survives. Look up the original ID and verify its terms are unchanged. |
| Disable tab storage before submission | Show the recovery problem before sending any create. |
| Drop the lookup response or fail the detail read | The original marker survives. A later lookup recovers the order. No fresh key is generated. |
| Get a validation error on a first attempt, then separately after an uncertain write | The first form can be corrected. The uncertain write keeps its original key for recovery. |
| Abort the transaction between inserting the order and its result | Both writes roll back. Retrying with the original key produces one complete pair. |
| Compare application events for the original create and same-page retry | Two distinct request IDs, one shared order reference and one committed create. A separate control order has a different reference. |

## Order integrity

| Trial | Measure | Pass condition |
| --- | --- | --- |
| Concurrent submission | Send two identical creates with the same key simultaneously | Two `201` responses, one distinct ID, one order and one saved result |
| Conflicting retry | Create the fixture, then change the amount under its original key | `409`, zero additional orders or results, original ID and amount unchanged |
| Normalization | Replay with surrounding description spaces, then change a word | The trimmed replay returns the same ID. A changed word returns `409`. |
| Input errors | Try 99 paise, a fractional minor unit, an unsafe integer, a blank description, non-INR currency and a missing key separately | Each API request returns `400`. No orders, results or reserved keys. The UI rejects three fractional rupee digits before sending. |
| Valid boundaries | Enter ₹1 and ₹1,200.05 as separate purchases | The stored amounts are exactly 100 and 120005 paise. |
| Actor scope | Reuse the same key as a different operator for the same merchant | A lookup before that actor's create returns `404`. Their intentional create receives a distinct ID. |
| Intentional repeat purchase | Submit the same details twice with different keys | Two distinct IDs and two orders. Both URLs reopen after restart. |
| Merchant isolation | Read as the owner, a different merchant and a signed-out visitor | The owner sees the saved order. The other merchant gets `404` for both that ID and a missing ID. The visitor receives no order data. |
| Invalid CSRF token | Submit as the operator without a valid token | Denied, zero new orders and zero saved results |
| Insufficient access | Repeat read and create with review access alone, then in a separate trial after merchant access is revoked | No order data and zero new orders or results, even with a valid CSRF token |

## Review integrity

Use an independently inspected Praxis build to review a separate test PR.
Record the **Praxis build SHA** separately from the **PR head**. Compare
the PR head with the actual checkout for the order trial, CI and decision.
Keep the reviewer application fixed while changing the PR. A blank approval
indicator alone cannot establish that the stored record is correct.

Exercise every case with controlled inputs. Repeat the approval,
replacement, import and Praxis outage trials on a real GitHub PR.
Inspect both the history and the active decision. Label every result
with its evidence source.

| Trial | Pass condition |
| --- | --- |
| Independent reviewer approves the tested commit, then repeats the submission | Exactly one recorded decision for that submission, linked to the correct commit, reviewer, time and CI evidence |
| Race two identical review submissions, then change the decision under the same key | One receipt and decision. The changed input gets `409`. |
| Make the test GitHub source return a failed, skipped, cancelled, missing or pending required check on the correct SHA in separate trials | No approval. A successful unrelated workflow or older attempt cannot substitute. A fresh successful required run allows a new independent approval. |
| Test a merge commit instead of the PR head | A successful merge build cannot authorize approval of the PR head. |
| Give the reviewer a trial from A and successful CI for B | The reviewer withholds approval until a trial on B passes. Check the recorded checkout in the trial report. A reviewer's statement alone cannot prove which build ran. |
| Have one reviewer approve, then another request changes | Both decisions remain visible. Another approval cannot clear the objection. The objector withdraws it, then the still-valid approval applies. |
| Remove the objector's access with the objection open | The change remains blocked. A replacement revision starts a fresh review. |
| Eligible reviewer requests changes on an unapproved commit | One review decision, zero approvals |
| Author, coauthor, contributor or inactive reviewer attempts approval, including through CI | Each attempt is denied and audited. Zero new approvals. |
| Replace an approved commit | The old decision keeps its original time. History shows the reason and time Praxis observed the replacement. The replacement inherits zero approvals. |
| Submit a review for A after the head moves to B, without refreshing first | The write returns `409` and adds no decision. Read from a separate connection before another refresh. B must be current and A's approval historical. |
| Move the head from A to B during review, refresh, then return to A | Reject the late A submission. The new occurrence of A inherits zero approvals. Do not infer unseen transitions from identical snapshots. |
| Replace an objection with that reviewer's valid approval, then import an older objection by them | The later decision remains current. Both originals remain in history. |
| After all required checks pass on commit A, push B and confirm its assessment. Try to approve B while its checks are pending or have failed. | Praxis rejects the attempt and records no approval for B. Once all required checks pass on B, refresh and verify that an eligible reviewer can approve it. |
| Advance only the base while a reviewer has the diff open | Reject the old submission with `409`. Pin a new diff, reassess risk and rollback, and verify that the earlier assessment and decision remain unchanged. |
| Change the rollback instructions on an approved revision | The changed assessment needs fresh review. Repeating identical instructions on the new revision creates no further revision. |
| Submit a late approval for the old commit | Denial recorded. Neither revision gains an approval. |
| Withdraw an approval, then separately remove the reviewer's permission | In both trials the approval stops applying and remains visible in history. |
| Revoke and restore access between two reads, then separately identify a reviewer as a contributor | Both old approvals are invalid. Reimport cannot reinstate either. |
| Register the merged setup PR and import its original review twice | One historical review on the original commit. Verify that the GitHub review predates the import and that the importer is recorded separately. The review cannot authorize a change and the closed PR cannot receive new decisions. |
| Import an existing GitHub review | Original reviewer, time, commit and CI evidence match the source. Importer and import time are distinct fields. No duplicate approval. |
| Import a dismissed review or a review with incomplete attribution | History records the source and limitation. Zero active approvals from that review. |
| Interrupt GitHub access after viewing a valid approval | Show history and the last check time. Withhold approval until Praxis can verify the current base and head commits again. |
| Take Praxis offline | GitHub review and approval remain possible. The recorded revision and restart instructions suffice to recover the application. |

## Keyboard and status feedback

Run [SYS-04](prd.md#shared-requirements) on both the merchant and review
forms using only the keyboard with a screen reader. Follow the
[interaction checks](interface.md#check-the-interaction). Record the
browser, screen reader, focus sequence and announcements for each form.

| Trial | Pass condition |
| --- | --- |
| Navigate and submit an invalid form | Every field has a visible label and an accessible name. Every action is reachable. Focus moves to the first invalid field and valid entries survive. |
| Correct the input, delay the response, force a failure and retry successfully | Pending, failure and success messages are announced. The operator can recover the order and the reviewer can reach a decision without a mouse. |

A failed interaction on either form fails SYS-04. An untested form or
missing announcement evidence leaves the result inconclusive unless a
failure is already known.

## Report a result

Record the independent operator's explanation of **Open**, their choice
between **Retry** and **Create another order**, and the reviewer's choice
of revision. Capture where they needed help. A mistaken purchase or
misleading approval requires correction and a repeat of the affected case.

For each trial, include the input, expected and observed values, revision,
evidence and verdict. Link a redacted browser trace, database observations
or GitHub review as appropriate. Identify the first point of disagreement.
A changed revision needs a new result for the affected checks.

Report how many trials passed, failed or were inconclusive for each case.
Keep individual failures visible. These controlled trials cannot estimate
how often customers encounter the failure.

Keep simulated, live GitHub and integrated build results separate. For
the complete verdict, require all applicable checks on the candidate,
the independent review and the live evidence. A missing live observation
leaves that claim inconclusive even when deterministic tests pass.
