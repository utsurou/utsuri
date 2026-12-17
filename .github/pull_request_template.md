By submitting this pull request, you agree to the Utsuri contributor terms in `CONTRIBUTOR_TERMS.md`.

## Problem

<!-- Link the bug report or the requirement. Describe the affected user and failure.
For a worked example, see https://github.com/UKGovernmentBEIS/inspect_ai/issues/7315
and https://github.com/UKGovernmentBEIS/inspect_ai/pull/7319 -->

## Change and scope

<!-- Explain why this change works, what must remain unchanged and any migration
or rollback steps. In the Inspect example, the fix resolved the configured log
directory while preserving access checks on incoming requests.
Identify any third-party material, its source and its license. -->

## How to verify

<!-- For a bug, reproduce it yourself on the base revision before changing code.
Run the same check on the proposed revision. Include commands, inputs, environment
and the regression test. Describe any replay and its limits. For a new behavior,
link the acceptance criterion and show how to check it.

The Inspect author tested the same log directory on macOS. With the relative
path, the viewer returned 403 before the change and 200 after. The absolute
path worked in both runs. Replace the blank cells with your own evidence. -->

| Revision | Command or steps | Expected | Observed |
| --- | --- | --- | --- |
| Base | | | |
| Proposed | | | |
| Comparison case | | | |

## Limits and follow-up

<!-- Link redacted evidence or CI results. Which checks failed or did not run?
If you cannot demonstrate the failure, keep the issue open and the fix unverified.
For bug fixes an independent reviewer must repeat the check on both revisions
and record the result in the GitHub review. -->
