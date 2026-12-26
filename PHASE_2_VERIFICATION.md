# Phase 2 verification

All results below are from actual runs in the build sandbox, executed from a clean copy of the packaged tree (fresh `npm ci`) on 2026-10-31.

## Commands and results

| Command | Result |
|---|---|
| `cd backend && PUPPETEER_SKIP_DOWNLOAD=1 npm ci && npm test` | 50 tests, 50 pass, 0 fail (api 10, converters 5, socket 7, dashboard 8, versions 20) |
| `cd frontend && npm ci && CI=true npm test -- --watchAll=false` | 2 suites, 15 tests pass (drafts 11, ui 4) |
| `cd frontend && CI=true npm run build` | "Compiled successfully" (CI mode: ESLint warnings are errors, so lint is clean). No TypeScript in this project. |
| `node backend/test/e2e-server.js` + `node qa/browser-smoke.js` (headless Chromium) | 27 pass, 0 fail |
| fresh harness + `node qa/browser-smoke-phase2.js` | 35 pass, 0 fail |

## What the tests cover
- Revisions: snapshot triggers (autosave interval, session end, pre-restore, checkpoint, restore), no duplicates for unchanged content, blank documents, immutability, numbering from 1, large (600k-word) revisions, empty documents.
- Comparison: insert/delete/replace segments, identical fast path, size limit (413), comparison never writes.
- Restore: creates a new revision, history preserved, epoch bump, `document-restored` broadcast; stale clients refused; duplicate `saveId` answered idempotently; failed saves retryable.
- Permissions: non-member 404, viewer/commenter cannot checkpoint/restore (403), unauthenticated 401, duplicate does not inherit sharing, cascade delete only touches that document's versions/comments.
- Drafts (unit): none/identical/recover/stale classification, pruning, quota failure.
- Browser (real UI): star/duplicate, history list with author/time, checkpoint dialog, preview, inline compare (green insert, struck-red delete), restore confirm text names the revision and says it creates a new version, live update of a second open editor, history grows without deletion, viewer has no checkpoint/restore controls, draft written while dirty and cleared after server confirmation, Recover and Discard, stale-draft warning, "Recover anyway" keeps a checkpoint of the server version, mobile overflow, no console errors.

## Bugs found and fixed during verification
- First revision was numbered 2 (legacy `Document.version` default 1): now numbered 1 (+ test).
- Status checks matched "Unsaved changes" as "Saved" (substring), which made two smoke steps pass/fail by timing; checks now match the status text exactly. The "missing compare highlight" was this test-timing issue; the UI was verified visually (screenshots) and via the delete/insert assertions.
- Phase 1 smoke outline/share checks were racing renders; they now wait for the element (assertions unchanged).

## Not tested / limitations
- **No real MongoDB.** Backend tests use in-memory stand-ins for Mongoose models; real queries, populate, `$inc`, `returnDocument`, indexes were not exercised. In-memory tests do not prove DB integration.
- PDF export (needs Chromium for puppeteer), Google sign-in, Docker/compose, and multi-instance deployment were not tested.
- Frontend has no unit tests for diff rendering or the dialogs (covered only by browser smoke).
- In-process lock = single backend instance. Version-number index is non-unique. Comparison is text-only. Comment anchor drift and the Phase 1 backlog remain (see `HANDOFF.md`).

## Setup
See `README.md`: copy the two `.env.example` files, fill placeholders (MongoDB URI, JWT secret, Google client id, origins), `npm install` in `backend` (`PUPPETEER_SKIP_DOWNLOAD=1` if Chromium downloads are blocked) and `frontend`. Optional env: `VERSION_MIN_INTERVAL_MS` (automatic snapshot interval, default 300000).
