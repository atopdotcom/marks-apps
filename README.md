# Mark's Apps Launcher

Independent application entry point, stage 1. Publish via GitHub Pages (main, root). No dependencies, backend, app data access, or changes to Balda and Manuscript Cards.

- Published build: live deployed version marker, network request without using stale cache.
- Running build: actual accessible same-origin window opened through the Launcher. Unknown otherwise.
- Offline build: matching service worker build on this browser profile, not necessarily running version.
- Balda can activate updates automatically; confirmation precedes opening when the local build is unknown or differs. Card Editor uses its own safe update control. The Launcher never sends mutating commands to either application, touches their data, or rolls them back.
- Launcher: fixed self-contained offline bundle, version authority release.js, updates checked on startup, focus, connectivity and every minute. Approval switches to a downloaded version; natural worker activation retains selected bundle. Restore previous Launcher switches to the previous retained bundle without touching app storage. Browser cache eviction can remove offline builds.
- Window access may be unavailable in iOS standalone mode, separate profiles, or other origins; those versions stay unknown. Installation through browser UI, not a native installer.
- No reminder integration in stage 1. No data synchronization changes.
- Version history: retain latest five stable backup branches plus permanent baseline where applicable; existing apps preserved on backup/pre-launcher-20261227. Balda main at 133938f3a2eb656729769098e9a1d236858165fa, Cards main at fb9d3f3d5919ef8ff1a3ff8655e529a3b3cbced9.
- Before each new release: create a backup branch at prior stable commit; update release.js, test, deploy, verify published version; only prune ordinary backups after five newer verified backups exist.
- Test: node --test core.test.cjs. Physical Windows/iPhone/iPad checks require those devices.


## Stage 2 reminder integration candidate
The Card Editor card receives a due-reminder count computed from its same-origin v2 working copy using the Card Editor's authoritative model.js. No separate count is stored and no card content is sent. If the local copy or model is not observable (for example isolated iOS PWA storage), status is unknown. No change to Balda. This branch must only be deployed after Card Editor v2 is deployed and verified.
