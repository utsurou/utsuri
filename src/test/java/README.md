# Application tests

Use PostgreSQL for checks that depend on transactions or constraints.
Mirror the Java package under test.

The [verification protocol](../../../docs/acceptance.md) defines the required
cases. [Local setup and CI](../../../docs/getting-started.md) separates
repeatable checks from trials that require a live GitHub pull request.

For the [lost response test](../../../docs/acceptance.md#lost-response-after-commit),
record the committed ID **before** retrying. Counting one row afterward
would also pass if the first request failed and the retry created the only
order.
