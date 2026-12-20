# Contributing to Utsuri

**By submitting a pull request, you agree to the [contributor terms](CONTRIBUTOR_TERMS.md).**
Contributions use the same [GPLv2 license](LICENSE.md) as Utsuri.

Choose a [product requirement](docs/prd.md) and follow its links to the
contract and acceptance test. For example, a change to **Retry** should
cover PAY-02 and preserve the deliberate second purchase in PAY-04.
Check the [local setup](docs/getting-started.md) before writing code.
Search open and closed issues and pull requests.
If the same problem is already under discussion, add new evidence there.

## Open an issue

In GitHub, choose **Issues → New issue**. The links below show the form
definitions.

| Form | When to use it | What helps someone check it |
| --- | --- | --- |
| [Bug report](.github/ISSUE_TEMPLATE/bug_report.yml) | You observed a failure | Affected revision, impact, steps, expected and actual results, and a working comparison |
| [Engineering issue](.github/ISSUE_TEMPLATE/change_request.yml) | You need a feature, a maintenance change or a documentation update | The problem, supporting evidence, expected outcome and a check a reviewer can repeat |
| [Share a use case](.github/ISSUE_TEMPLATE/use_case.yml) | You want to tell us how you used the design or software | What you tried and what happened. Sharing is optional. |

A failure that happened only once is worth reporting. Include the last
successful step, what you observed and what you tried afterward. Use test
data. Remove credentials, customer information and personal paths from
commands, screenshots and logs. Never repeat a live customer transaction
to reproduce a bug.

## Assign an issue

When an issue opens without an assignee, [Assign work](.github/workflows/assignment.yml)
picks the next writer in the rotation. That person investigates the report,
asks for missing details and decides whether to implement, redirect or close
it. Assignment does not establish that a bug is confirmed.

An existing assignment takes precedence. The `ready` label can record
triage completion, but it does not trigger assignment.

To hand off an issue, select the new person under **Assignees**. The
workflow removes earlier individual assignees. To leave the issue
unassigned, clear the assignee. Reopening an issue or changing its labels
does not assign someone again. Only automated assignments count toward
the rotation, even if a simultaneous manual assignment immediately replaces one.

Maintainers set the `ISSUE_ROTATION` repository variable to a comma-separated
list of GitHub usernames in rotation order. Update it when membership
changes. The workflow skips users without write access. It finds the last
automated assignment in the repository's issue events. If no eligible
writer is available, check the failed run before retrying.

## Fix a bug

1. **Report the failure.** Try to reproduce it on the affected revision
   with test data. If it happened only once, report what you observed and
   what you could not verify.
2. **Reproduce it independently before changing code.** Link the issue
   and record the failing base revision. Add a regression test or a
   repeatable check for a documentation or setup defect. Run the same
   check against the proposed fix.
3. **Verify the comparison.** A reviewer who did not contribute to the
   fix repeats the check on both revisions and confirms that the working
   case still passes. Record the revisions and results in the review.

For intermittent failures, explain how a sanitized replay reproduces the
condition and what it leaves untested. Keep a proposed fix unverified until
the failure can be demonstrated.

## Submit a pull request

Create a branch from the current `main`. Run the applicable
[local checks](docs/getting-started.md#check-the-dependencies), push your
branch and inspect its CI result in GitHub Actions before opening a PR.
CI runs on every branch push and on PRs targeting `main`.

Open a pull request against `main` for every change, including documentation.
Report failed and skipped checks in the PR. Use a draft for unfinished
work or to investigate a CI failure. A passing branch run does not replace
the required check on the current PR revision.

Use the [PR template](.github/pull_request_template.md). Describe the user
impact, link the issue or requirement and identify what must stay unchanged.
Identify any third-party material, its source and its license.
Update the relevant contract and [verification checks](docs/acceptance.md)
if behavior changes. Report failures and skipped checks alongside successes.

### Example of independent reproduction

The [Inspect bug report](https://github.com/UKGovernmentBEIS/inspect_ai/issues/7315)
compared a relative path and an absolute path to the same log directory.
The [PR author](https://github.com/UKGovernmentBEIS/inspect_ai/pull/7319)
reported HTTP 403 for the relative path before the fix and HTTP 200 after it.
The [reviewer](https://github.com/UKGovernmentBEIS/inspect_ai/pull/7319#pullrequestreview-6316642116)
reproduced the failure on the parent commit and confirmed the log opened
on the new one.

For an order retry, the equivalent comparison is a deliberate new purchase
with identical details. A fix that merges both purchases would prevent a
duplicate by discarding a legitimate order.

## Review a change

Hold the merge if rights to the submitted material are unclear.

Follow the [bug reproduction steps](#fix-a-bug) for fixes. Record what you
tested, the commit, any CI evidence and your decision in the GitHub review.
Authors and coauthors cannot approve their change. Review a replacement
revision separately.

Before merging, require a passing `skeleton` check, resolved conversations
and approval from at least one independent [code owner](.github/CODEOWNERS).
The latest reviewable push needs approval from someone else. If the
assigned reviewer contributed to the change, request a different member
of Utsuri under **Reviewers**. The workflow removes earlier pending
individual requests. It leaves team requests, bot requests and submitted
reviews in place. If the diff changes, repeat the affected
checks and obtain fresh approval. Squash the approved change into `main`.

### Configure merge protection

The [main ruleset](.github/rulesets/main.json) is a configuration file.
Committing it alone does not protect a branch. Before granting write
access, confirm the `skeleton` check runs in GitHub Actions and
[import the ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository)
under **Settings → Rules → Rulesets**. Verify that the rule is active on
`main`, with no bypass entries. Enable squash merging and automatic
deletion of merged branches in repository settings.

Give the visible `@utsurou/utsuri` team write access. Check that
GitHub recognizes the [code owner](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
on `main`. In the team's [review settings](https://docs.github.com/en/organizations/organizing-members-into-teams/managing-code-review-settings-for-your-team),
enable round robin for one reviewer and notify only requested members.
Select **Count existing requests** so a member already requested for
review counts toward the limit of one.
Check a ready PR against `main` with an eligible reviewer available.
Expect one individual request. GitHub may also display the team until
that reviewer responds. If everyone is busy, the request stays with the team.

Confirm that an unapproved PR cannot merge and that changing an approved
diff requires fresh review. Reviewers must check for coauthors and other
contributors themselves.
