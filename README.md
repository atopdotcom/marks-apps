# Mark’s Apps

The application shell provides common navigation, Settings and Status & Activity.
Balda and Project Editor run within the shell at their existing paths and
retain independent business logic, storage, releases and credentials.

See [INTEGRATION.md](INTEGRATION.md) for the module protocol, migration,
release gates and recovery procedure.

Run the shell tests with `node --test core.test.cjs`. After changing the
release version or any bundled asset, run `node build-bundle.cjs` and test
the complete integration before publication.

The local integration suite is `browser-test.cjs`. Set
`MARKS_APPS_TEST_ROOT` to the assembled test workspace containing the shell,
Balda, Card Editor and baseline trees. The suite uses synthetic GitHub data
and an isolated Chromium profile.
