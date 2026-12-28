# Mark’s Apps integration

This candidate replaces the launcher with a common application shell. It runs
Balda and Project Editor in same-origin frames at their existing application
paths. The modules remain independently deployed and own their data, GitHub
requests, credentials, synchronization, updates and recovery actions.

## Module protocol 1

The registry in `core.js` defines module IDs and relative URLs. Each module
loads `module-bridge.js` and exposes `window.marksModule` with `status()` and
`command(type)`. The bridge accepts only same-origin messages from the
Mark’s Apps parent and supports `STATUS`, `SETTINGS` and `CHECK_UPDATES`.
Responses carry a request ID and a bounded status object. The shell validates
both origin and frame source. No manuscript, token or credential crosses
the protocol. Module failures and unavailable frames show unknown status.

The status object contains protocol, ID, running version, state, update state,
safe-to-reload, settings capability and optional last successful sync time and
sync state. A module must only report safe when it has no active edit or sync.
The shell keeps a bounded session activity history without user content.
Separate browser profiles and suspended Home Screen apps cannot be inspected.
Same-origin frames are a coordination boundary, not a security sandbox.

## Release and recovery

Keep the existing paths and storage keys. Deploy backward-compatible module
releases first, verify their running versions and offline caches, then deploy
the shell after approval. The legacy launcher and installed clients may require
a reopen to enter the new shell. Never migrate browser data by copying it into
the shell. Existing legacy clients cannot be forced to reload safely.

Update the version in `release.js`, run `node build-bundle.cjs`, then run
`node --test core.test.cjs`. The service worker verifies the bundle hashes
before activation and waits for open modules to report a safe point. The
previous cached shell can be restored from Settings where available. Browser
cache eviction can remove recovery bundles. Restore source from a verified
GitHub commit if a cached bundle is unavailable.

Before publication, preserve the current production source for each repository,
record commit IDs and SHA-256 hashes, and verify extraction into an empty
directory. Keep five distinct stable source versions where available and the
designated Balda baseline. Candidates do not count as stable backups.
Software rollback never restores old user data automatically.
