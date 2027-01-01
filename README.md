# Mark’s Apps

The application shell provides common navigation, Settings and Status & Activity.
Balda and Project Editor run within the shell at their existing paths and
retain independent business logic, storage, releases and credentials.

See [INTEGRATION.md](INTEGRATION.md) for the module protocol, migration,
release gates and recovery procedure.

Run the shell tests with `node --test core.test.cjs`. After changing the
release version or any bundled asset, run `node build-bundle.cjs` and test
the complete integration before publication.

Run `node tools/verify-integration.cjs` to prepare the integration workspace
and run the shell and browser tests. It fetches `main` for Balda and Card
Editor, checks out pinned baseline commits, and prints the exact revisions.
The shell under test is the current checkout. Git, Node.js 24, GitHub read
access and Chromium are required. Set `CHROMIUM_PATH` if Chromium is not in
a standard location.

The managed cache defaults to a directory under the OS temporary directory.
Set `MARKS_APPS_TEST_CACHE` to a separate persistent directory if the
environment supports one. Existing managed checkouts are fetched on each
run. Unmanaged directories, unexpected origins and dirty checkouts are
rejected. A fresh cache is shallow-cloned. No background synchronization runs.
The browser suite uses synthetic GitHub data and an isolated Chromium profile.

Run setup unit tests with `node --test tools/verify-integration.test.cjs`.
For a manually assembled workspace, `browser-test.cjs` also accepts
`MARKS_APPS_TEST_ROOT`; `MARKS_APPS_SOURCE_ROOT` optionally selects the shell
checkout independently of that workspace.
