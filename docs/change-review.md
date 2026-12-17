# Praxis · Review a change

[Review screen](interface.md#praxis) · [Storage](data-model.md#review-transaction) · [Verification](acceptance.md#review-integrity)

A reviewer needs the exact diff, the checks that ran and the current
decision. Keep the history of an approved change when someone pushes
another commit. Show the replacement as awaiting review.

## Review API

Use the [session and CSRF contract](identity-access.md). The server
resolves identities and reads the configured GitHub repository. The
browser supplies the revision it saw for comparison. It cannot establish
reviewer identity, the live PR head, a CI outcome or the decision time.

| Request | Input | Success |
| --- | --- | --- |
| `POST /changes` | PR number, risk and rollback instructions | `201` with change ID and current revision, or a history-only record for a closed PR. An existing PR returns its change with `200`. |
| `GET /changes` | No body | `200` with `{"items":[]}` or summaries containing ID, PR, revision and current state |
| `GET /changes/{id}` | No body | `200` with the current snapshot, original links, evidence, review history and active state |
| `POST /changes/{id}/refresh` | No body | `200` with the refreshed snapshot. Record a replacement revision if the base or head changed. |
| `PUT /changes/{id}/assessment` | Current `revisionId`, `risk` and `rollback` | `200` with the assessed revision. A stale revision returns `409`. |
| `POST /changes/{id}/reviews` | Revision ID, SHA, decision, reproduction steps and observed result | `201` with decision ID, revision ID and decision |
| `POST /changes/{id}/reviews/{decisionId}/withdraw` | Current revision ID and reason | `201` with a withdrawal receipt linked to the original decision |
| `POST /changes/{id}/imports` | GitHub review ID | `201` with an import ID or `200` with the existing import |

Example bodies for opening a change and reviewing it follow. Substitute
the real PR number, revision and observations. The SHA placeholder stands
for the full commit ID.

```json
{"pr":24,"risk":"A retry could create two orders","rollback":"Restore the previously reviewed order form"}
```

```json
{
  "revisionId": "r1",
  "sha": "<full-head-sha>",
  "decision": "request_changes",
  "steps": "On <trial-checkout-sha>, suppress the response after commit and select Retry. See <redacted-trial-report>.",
  "observed": "The retry returned a different order ID"
}
```

For an order change, the independent reviewer compares the checkout in
the [trial record](acceptance.md#demonstrate-the-result) with the PR head.
Record that checkout and a reference to the redacted trial in `steps`.
If the checkout is missing or differs, withhold approval and repeat the
trial on the current head. Praxis checks the revision and CI against
GitHub. It cannot verify a local checkout from the reviewer's text.

A review accepts `approve` or `request_changes`. Require nonempty
evidence. Send an `Idempotency-Key` on review and withdrawal writes.
A retry of the same submission returns the original receipt. Changed
input under that key returns `409`. Always read the current state after
a write, including a replay.

A detail response includes `id`, `repository`, `pr`, `diffUrl`, `risk`,
`rollback`, `revisionId`, `baseSha`, `sha` (head), `contributors`, `evidence`, `history` and
`state`. Bind the diff to the stored base and head SHAs, separately from
the moving PR link. Show the source time, source actor and revision on each decision.
When a decision stops applying, return the reason and the time Praxis
observed the change. Keep the original decision time intact.
Include importer and import time for imported decisions. Keep the
[underlying records](data-model.md#review-transaction) available for comparison.

The opening risk and rollback apply to the initial revision. On replacement,
show the previous assessment for reference. An active engineer must confirm
or edit both fields for the new revision using the assessment endpoint.
Append the assessment with its actor and time. A changed assessment on
an already assessed revision creates a new review revision, even if the
code is identical. An identical resubmission changes nothing. The person
who supplied the assessment is a contributor to that change.

## GitHub evidence

1. Load the [source PR](https://docs.github.com/en/rest/pulls/pulls), current
   head and all contributors, including coauthors and people who helped
   write the fix. Include recorded contributors beyond the commit list.
   Include later disclosures in the review record. Match accounts by verified IDs.
   If attribution is incomplete or disputed,
   withhold approval until an independent reviewer resolves it.
2. Read the configured workflow's [runs](https://docs.github.com/en/rest/actions/workflow-runs)
   and [job results](https://docs.github.com/en/rest/actions/workflow-jobs).
   Require the correct repository, PR, trusted workflow definition, latest
   applicable run and attempt, and proof of the actual checkout SHA.
   A link, a job name or an earlier successful run alone cannot prove
   that the current revision passed.
3. Require **success** for every [required check](getting-started.md#ci-and-independent-review)
   on this head. Pending, failed, cancelled, skipped, neutral or missing
   checks block approval. This is stricter than GitHub's
   [protected branch defaults](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
4. Read [GitHub reviews](https://docs.github.com/en/rest/pulls/reviews)
   from their original PR. Verify repository, PR, reviewer, commit, time
   and decision before import. Importing an old or dismissed review
   preserves history only. An imported approval counts only if independence,
   revision and successful CI at review time are verifiable and still valid.
   Never treat the importer as the reviewer.

### Import the first review

Keep the original PR, CI output, independent review and restart instructions
in GitHub. Once Praxis runs, use `POST /changes` with the original PR number,
even after merge. A closed or merged PR has state `archived`. Allow reads,
refresh and historical imports only. Submit `{"reviewId":42}` with the
actual source review ID to the imports endpoint. If its commit is absent,
create a history-only revision using the original source evidence. Mark
missing facts as unknown. Never substitute the current diff or reactivate
an archived decision. Praxis neither merges code nor changes GitHub reviews.

## Decision rules

Refresh upstream facts when opening a detail page, before any decision
and before reporting an approval as current. Recheck both base and head
after collecting evidence. If either SHA changed, reject the stale write.
A GitHub read and local commit cannot be atomic. Show the observation time.
Start a new revision on every observed base or head change, including
changes established by source history. Comparing two identical SHA pairs
cannot detect an intervening unobserved change and reversal. The local
verdict covers observed revisions only. If history conflicts or an update
was missed, require a new independent review. A cached
result cannot authorize a decision during an outage.

```mermaid
flowchart TD
    A["Read current evidence"] --> B{"Base, head and contributors verified?"}
    B -->|No| C["Evidence unavailable"]
    B -->|Yes| D{"Unresolved request for changes?"}
    D -->|Yes| E["Changes requested"]
    D -->|No| F{"Assessment complete and checks passed?"}
    F -->|No| G["Approval blocked"]
    F -->|Yes| H{"Valid independent approval?"}
    H -->|No| I["Awaiting review"]
    H -->|Yes| J["Approved for this revision"]
```

Apply these rules to both imported and in-app decisions.

- **Eligibility.** Recheck active review permission and authorship at
  submission. Deny authors, coauthors, anyone who contributed to the change
  and jobs attempting to approve for a person. An eligible person can
  request changes even when CI has failed.
- **Disagreement.** Save each eligible decision, then compute the state.
  Each reviewer's latest valid decision supersedes their earlier decision
  atomically. Use original decision time for imports, never arrival time.
  If order cannot be established, withhold approval. Withdrawal leaves
  no earlier approval active. An unresolved objection blocks the change
  even when other approvals exist. Only the objector can withdraw it or
  replace it with an approval after verification. If the objector loses access, keep
  the objection visible and require a new revision for fresh review.
- **Approval.** With no unresolved objection, one eligible independent
  approval backed by current successful evidence is sufficient. Withdrawal,
  dismissal, loss of permission or becoming a contributor invalidates the
  affected approval. Restoring access cannot reactivate it.
- **Replacement.** A new revision starts with zero decisions. Until it
  has its own assessment and successful checks, block approval. Reusing
  an earlier SHA cannot restore an earlier decision.
- **Unavailable evidence.** Show `evidence_unavailable` and history only
  if the upstream state cannot be verified. Review in GitHub while Praxis
  is offline. Reconcile the original records on recovery.

Use `changes_requested`, `checks_blocked`, `awaiting_review` and `approved`
for the remaining states in the diagram. An unverified list entry must
show the last observation time and direct the reviewer to refresh.
For `checks_blocked`, identify the missing assessment or each unsatisfied
check. If an observed base or head changes while processing a request,
require the new revision ID even when the previous SHA still matches.

## Failure responses

Return a machine-readable code such as `{"code":"stale_revision"}`.
Audit rejected attempts without granting approval.

| HTTP | Condition |
| --- | --- |
| `400` | Missing fields, malformed key, unsupported action or empty evidence |
| `401` or `403` | Missing session, failed CSRF check or ineligible actor |
| `404` | Change, review or source PR outside the accessible scope |
| `409` | Stale revision, conflicting submission, new decision on a closed PR or unmet approval requirements |
| `503` | GitHub unavailable or evidence cannot be verified for a write. Preserve the previous history. |
