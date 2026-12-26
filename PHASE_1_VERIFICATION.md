# Phase 1 verification report

Environment: Linux sandbox, Node 22, Chromium via Playwright. **No MongoDB, no Google OAuth, no Docker daemon runs.**

## Commands and results

| Command | Result |
|---|---|
| `cd backend && PUPPETEER_SKIP_DOWNLOAD=1 npm ci` | OK (Chromium download is blocked in the sandbox) |
| `cd backend && npm test` | **22 / 22 pass** |
| `cd frontend && npm ci` | OK |
| `cd frontend && CI=true npm run build` | **Compiled successfully** (lint warnings are errors in CI mode) |
| `cd frontend && CI=true npx react-scripts test --watchAll=false` | **4 / 4 pass** (baseline: 1 stale test failing) |
| `node backend/test/e2e-server.js` + `node qa/browser-smoke.js` | **27 / 27 checks pass** (headless Chromium, 1440x900, 820x1000, 390x780) |

## What the tests actually cover

Backend (`backend/test`, models replaced by in-memory stand-ins in `test/helpers/fakeModels.js`, so Mongo query semantics are **not** exercised):
- Unauthenticated requests rejected on documents/comments/export routes.
- Non-members get 404 for read/comment/export; viewers can read/export but get 403 on comments and replies; owner-only PATCH with `title` whitelist; create ignores client owner/collaborators; sharing rules (owner only, not self, no duplicates, list/remove); comment authorship taken from token; markdown export formatting + safe filename; DOCX export returns a valid zip.
- Converters: HTML escaping, `javascript:` links blocked, lists/headings.
- Socket.io with two independent real socket.io clients: refused without/with bad token; non-member cannot join; edits, presence and cursor relay between two editors; cursor removal on disconnect; viewer cannot broadcast or save; spoofed `documentId` cannot write to another document; invalid payloads (e.g. the string "Loading document...") rejected; autosave versions throttled; collaborator removed mid-session cannot save.

Browser smoke (real Express + socket.io + built SPA, seeded users, tokens injected into `localStorage`):
dashboard list; AI strings absent in the UI and `/ai/rewrite` returns 404; owner editor editable with "Saved" status and title; two browser sessions edit the same document and see each other's text in both directions; presence shows 2 people; autosave persisted both users' edits server-side; viewer: contenteditable=false, view-only banner, no Share button, read-only title; comment create + reply via UI; viewer comment rejected by API; find / replace-all; outline; share dialog lists 3 people; Escape closes dialogs; Markdown export download through the authenticated menu; missing document shows an error state; no horizontal overflow at 390 px; no unexpected console errors (the blocked Google script and the deliberate 404 probe are filtered).

## NOT verified (do not assume these work)

- Real MongoDB (Mongoose queries, `populate`, indexes, `$inc`, `returnDocument`), real Google sign-in, real JWT issuance via `/auth/google`.
- **PDF export** (needs Chromium for `html-pdf-node`); DOCX only checked as a zip, not opened in Word.
- Docker build/compose; deployment on Render.
- Firefox/Safari, real touch devices, screen readers, the CSS Custom Highlight API fallback path, image insertion through the file picker, printing.
- Offline/reconnect resync was implemented but not exercised in a browser (no network-drop test).
- Load / performance; rate limiting (none exists).

## Bugs the verification found and fixed during Phase 1
Remote-cursor overlay swallowed clicks; comment replies rejected by a wrong access lookup; share dialog invite row mis-laid-out; desktop sidebar close button had no effect.
