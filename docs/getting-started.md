# Set up Utsuri

[Product requirements](prd.md) · [System specification](README.md) · [Acceptance checks](acceptance.md)

You can install the dependencies, check the public files and start a
local PostgreSQL database. No application server or browser page exists
yet. You do not need payment credentials or a GitHub token.

## Prerequisites

The local setup and CI require no GPU or model download. The application
and PostgreSQL must also run on CPU alone. See [how to observe a retry](acceptance.md#lost-response-after-commit)
once the order screen is available.

Run the commands from the repository root. Use PowerShell on Windows
or a shell on Linux or macOS. Start the Docker engine first.

| Tool | Check | Expected result |
| --- | --- | --- |
| Git | `git --version` | Git can read the checkout |
| [JDK 21](https://adoptium.net/temurin/releases/?version=21) | `javac -version` | Version 21. Set `JAVA_HOME` to the JDK directory, one level above `bin`. |
| [Node.js](https://nodejs.org/en/download) and npm | `node --version` and `npm --version` | Node 24, npm 11. CI uses [the pinned Node version](../web/.nvmrc). |
| [Docker Compose](https://docs.docker.com/compose/install/) | `docker info` and `docker compose version` | A reachable Linux container engine and Compose with `up --wait` support |

The [Maven Wrapper](https://maven.apache.org/tools/wrapper/) downloads
Maven 3.10.3. On Linux or macOS, install `unzip` so the wrapper can use
the ZIP file matching its checksum. The database image includes `psql`.

## Check the dependencies

Run `./mvnw.cmd -B -ntp test-compile` in PowerShell or
`sh mvnw -B -ntp test-compile` on Linux or macOS.

Expect Maven to report **BUILD SUCCESS** even when there are no Java
sources. The [Maven project](../pom.xml) resolves Spring MVC, Security,
JDBC, the PostgreSQL driver and test dependencies.

Run these commands in PowerShell, Linux or macOS. Stop if a command fails.

```sh
npm --prefix web ci --ignore-scripts
npm --prefix .github/scripts ci --ignore-scripts
node .github/scripts/check-repository.mjs
node --test ".github/scripts/*.test.mjs"
node .github/scripts/check-database.mjs --disposable
```

The first command installs React, Vite and Playwright from the
[web lockfile](../web/package-lock.json). The second installs the
[verification tools](../.github/scripts/package.json) separately.
The last command creates a temporary Compose project on a dynamically
assigned loopback port. It removes that project and its volume on exit.
You do not need a local `.env` for this test.

## Start PostgreSQL

1. Copy [the example](../.env.example) to `.env` if you do not already have
   one. Use `Copy-Item .env.example .env` in PowerShell or
   `cp .env.example .env` on Linux or macOS.
2. Set `POSTGRES_PASSWORD` in `.env` to a unique local password. Use 48
   random hexadecimal characters to avoid differences in how Node and
   Compose read special characters. If you use `#` or `$`, enclose the
   password in single quotes. If port 5432 is in use, change
   `POSTGRES_PORT`. [Shell variables override the file](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/).
   Keep `.env` out of Git.
3. Run `docker compose up -d --wait db`. Check `docker compose ps db` for
   a healthy database bound to `127.0.0.1`.
4. Check that a client on your machine can reach the published port.

```sh
node --env-file=.env .github/scripts/check-database.mjs
```

This command only reads the database and user names. Expect `utsuri`
and `utsuri_admin`. Use this account only for local
database setup. The application will need its own restricted role.
Run `docker compose down` to stop the service and retain the named volume.
The [PostgreSQL image](https://hub.docker.com/_/postgres) reads initialization
settings on an empty volume. Editing `.env` cannot change an existing password.
Never remove a volume to troubleshoot a connection to data you need.

## What CI checks

The [skeleton job](../.github/workflows/ci.yml) compares the checkout
with the PR head or the commit pushed to `main`. It runs the dependency
checks and the following trials.

| Check | Expected evidence |
| --- | --- |
| Documentation | Required IDs are present and unique, each row links to evidence, and the diagram preserves the retry key. Local links and JSON examples parse. |
| Merge policy | The [ruleset](../.github/rulesets/main.json) requires one code owner approval and the matching Actions job. [CODEOWNERS](../.github/CODEOWNERS) assigns every path to `@utsurou/utsuri`. [Verify reviewer assignment and enforcement on GitHub](../CONTRIBUTING.md#configure-merge-protection). |
| PostgreSQL | A host client writes through the published port, reconnects after container recreation and reads the same row. A wrong password must produce a password authentication error. |

The repository check also flags local configuration files and selected
credential patterns. It cannot establish that the hosted rules are active.

## Application requirements

The remainder of this page describes the target application. The setup
checks above do not exercise these behaviors.

The expected result is one Spring Boot process serving React and the API
over HTTPS, with a persistent PostgreSQL database. A clean run must work
with synthetic data and without payment credentials or GitHub write access.

### Before distributing a build

Utsuri uses [GPLv2 only](../LICENSE.md). The proposed framework,
[Spring Boot](https://github.com/spring-projects/spring-boot/blob/main/LICENSE),
uses Apache 2.0. [Apache's compatibility guidance](https://www.apache.org/licenses/GPL-compatibility.html)
describes a conflict with GPLv2. Review the actual dependencies and
packaging before distributing a combined application. A local build
cannot settle that question.

### Configure the application

Record the resolved versions with the test report. The application build
must build the UI and install the matching Playwright browser without a
separate dev server.

Provide a sample configuration with names and placeholders only. Supply
values through the local process environment. Keep keys, passwords and
trust material outside the checkout.

| Setting | Local contract |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `local` enables synthetic fixtures. Refuse those fixtures outside the local or isolated test profile. |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Application connection to the local database. Restrict the role to required data operations. |
| `MIGRATION_USER`, `MIGRATION_PASSWORD` | Apply versioned schema changes using a separate role. |
| `PGSERVICE` | Use a local **psql** service for the read-only verifier. Check the database name and current role before comparing records. |
| `TLS_CERT`, `TLS_KEY` | Paths to a local certificate valid for `localhost` and its private key. Trust the issuing test CA in the test browser. |
| `FIXTURE_CREDENTIALS` | Path to a local JSON object mapping [test account names](identity-access.md#test-identities) to passwords. Never log its contents. |
| `GITHUB_REPOSITORY`, `GITHUB_READ_TOKEN` | Only for the live review trial. Restrict the server to one repository and read access to PRs, commits, checks and workflow evidence. |

Bind the app and database to loopback. Provide a health check for the
database. Reject missing local credentials or invalid TLS configuration
with the setting name and no secret value. Keep offline GitHub fixtures
explicitly labeled. They cannot authorize a real review.

### Start and restart the application

These commands describe the application acceptance targets. The current
Maven project can finish `verify` without exercising an application.
Use `./mvnw.cmd` in PowerShell.

| Command target | Expected observation |
| --- | --- |
| `docker compose up -d --wait db` | [Compose](https://docs.docker.com/reference/cli/docker/compose/up/) reports a healthy database using a named volume. |
| `sh mvnw verify` | Build React and the application, migrate an isolated test database, run the automated checks below and package the application. Leave local orders untouched. |
| `sh mvnw spring-boot:run` | [Spring Boot](https://docs.spring.io/spring-boot/maven-plugin/run.html) applies pending local migrations and loads missing synthetic identities once. Open `https://localhost:8443/login`. |
| Stop the app with Ctrl+C and repeat the run command | Keep the database volume. Sign in again and open the saved detail URL. Compare the ID and amount through a separate SQL connection. |

Start with an empty, disposable database for a clean migration test. Start
again on the same schema to detect repeated seeds or migrations. A failed
migration must prevent the app from accepting traffic. Keep the failed
version and error available for diagnosis.

### CI and independent review

The proposed required checks are **build**, **database** and **browser**.
The same verification command must exercise all three. Separate reports
identify which cases ran, failed or were skipped.

| Check | Required evidence |
| --- | --- |
| Build | Java and React builds, packaged UI served by Spring, unit tests and MockMvc access tests |
| Database | Clean migration and restart, concurrent creates, rolled-back writes, decision replay and stale revision rejection against PostgreSQL |
| Browser | Playwright sign-in, lost response, refresh, expiry, deliberate repeat, access boundaries and review states using deterministic GitHub inputs |

Use read-only CI permissions and isolated test credentials for untrusted
changes. Keep the live GitHub token outside PR jobs. Run the live review
trial only on an independently inspected build against a separate test PR.
Never give an untrusted checkout access to the token. Follow GitHub's
[workflow security guidance](https://docs.github.com/en/actions/reference/security/secure-use).

Record the repository, PR, head SHA, actual checkout SHA, workflow and run
attempt, job outcomes and redacted reports. GitHub's
[pull request event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)
can default to a merge commit. Explicitly test the PR head for review.
Report a merge or integrated build separately under its own SHA.

Keep the first review, CI results and restart instructions in GitHub so the
application can be recovered without Praxis. The first build cannot review
itself. Use independent GitHub review to establish that build. Once Praxis
runs, [import that review](change-review.md#import-the-first-review).
Run the [live trials](acceptance.md#review-integrity)
separately. Passing offline tests cannot confirm that the GitHub integration works.
