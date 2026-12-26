# Changelog

## Phase 5D - final security audit, performance verification, disaster recovery, release
- SECURITY (reproduced red on 5C, fixed): PDF export let a document make the server's Chromium fetch arbitrary URLs (SSRF to localhost/internal/metadata addresses). `html-pdf-node` (puppeteer 10, 14 high advisories) replaced by `puppeteer-core` driving the system Chromium with JavaScript off, a CSP admitting only `data:` images, request interception, browser-process network blocking (`--host-resolver-rules`, dead proxy) and, when the host permits, an empty kernel network namespace (`unshare -n`, `PDF_NETNS`); the kernel layer is NOT available in the capability-dropped Compose container. Remote images are named in the PDF instead of fetched.
- SECURITY (red on 5C, fixed): Socket.IO connect rate limit keyed on `handshake.address` = the load balancer, so all users behind a proxy shared ONE bucket (60 burst, 2/s). New `utils/clientAddress.js` applies the same `TRUST_PROXY` rule as HTTP; spoofed `X-Forwarded-For` is ignored when no proxy is trusted. New per-socket `yjs-sync` rate bucket (`SOCKET_SYNC_BURST`/`SOCKET_SYNC_PER_SEC`).
- SECURITY (red on 5C, fixed): the legacy `PATCH /documents/:id/share/:userId {role:"owner"}` was non-atomic (racing or stale-owner requests could move ownership twice). It now shares the atomic conditional update with `transfer-ownership` (`services/ownership.js`).
- SECURITY (red on 5C, fixed): `withDocumentAccess` flushed a document (distributed lock + writes) BEFORE checking access, so a stranger could trigger flush work on others' documents. Authorisation is now first (light projection).
- NEW fail-closed production config (`config/production.js`): weak/placeholder `JWT_SECRET`, missing/`*` `CLIENT_ORIGIN` refuse startup. `/metrics` token comparison is constant-time.
- NEW Google replay protection: `POST /auth/nonce` issues hashed, single-use, TTL'd nonces (`AuthNonce`); `/auth/google` consumes the token's nonce atomically across instances. `GOOGLE_NONCE=optional|required|off`. The SPA requests and passes the nonce. NOT verified against real Google.
- Dependencies: `npm audit fix` (express, body-parser, socket.io stack, qs, path-to-regexp, mongoose, ...) removed all criticals; removed dead `exportService.js` and unused `html-pdf-node`, `node-pandoc`, `y-websocket`. Backend: 11 advisories remain (all in puppeteer-core's unused download/BiDi helpers); frontend: 38 remain (CRA build tooling, quill 2.0.3 HTML-export XSS not used by the app).
- Deployment: backend image installs Chromium + fonts (PDF export could not work in the 5C image); CI runs ALL integration suites (the `test:integration` script had omitted the 5B/5C suites), installs poppler and fails on skipped tests, and audits runtime dependencies at `critical`. Not executed (no GitHub Actions run).
- Tests: new `disasterRecovery.test.js` (backup under write load -> restore into a NEW replica set; Redis AOF kill -9 and total loss; cold restart of every mongod/backend), `hardening5d.test.js`, extended PDF/security/ownership/Google suites, browser E2E now 19 checks (PDF download through the UI, live ownership transfer across two instances). Load tools `load/sessionOverhead.js`, `load/resyncOverhead.js`.
- Measured (same machine, A/B against B3): no throughput or ack-latency regression; authenticated document GET +~1.3 ms p50 (+12%); see PHASE5D_VERIFICATION.md.

## Phase 5C - product features and integration acceptance
- PDF export rewritten around `services/pdfService.js`: bounded concurrency (`PDF_CONCURRENCY`, `PDF_QUEUE`, `PDF_TIMEOUT_MS`, busy -> 503 + Retry-After), page margins via PDF options, no clipping of long tokens/images, page-break rules, empty documents say so. `deltaConverters`: nested lists (indent), task lists, colors/background, sub/superscript; embeds other than images (video, formula, ...) are named in the output instead of silently dropped (PDF, Markdown, DOCX). Tests parse the generated PDF (`test/pdfExport.test.js`).
- NEW `POST /documents/:id/transfer-ownership` (owner only): one atomic majority-acknowledged update conditional on the caller still being owner; previous owner becomes editor; live sockets re-checked on every instance.
- Google sign-in hardened: fails closed (503) when `GOOGLE_CLIENT_ID` is unset (the library otherwise skips the audience check), requires a verified email, links an existing account by verified email, refuses (409) an email already linked to a different Google account, refreshes name/avatar, survives racing first sign-ins; refusals map to 401, server errors to 500.
- NEW `POST /auth/logout`: bumps `User.tokenVersion`; every JWT carries `tv`; `requireAuth` and the socket handshake refuse older tokens and tokens of deleted accounts; live sockets of the user are closed on all instances. Frontend sign-out button calls it (`AuthContext.signOut`).
- FIX comment anchors: relocation after a restore (and server-derived quotes) used `ytext.toString()` offsets, which exclude embeds, so comments after an image pointed one character off (silent drift). Now index-aligned (`indexText`).
- F1 closed: server sends `collab-resync` to its local clients when its Redis subscriber reconnects; the client (`collabSession.js`) also resyncs on gap detection (Yjs pending structs) and every 30 s while idle (`antiEntropyMs`, 0 disables) and never auto-resends after a forbidden/stale answer.

## Phase 5B-3 - load, stress, soak, failure injection
- NEW reproducible load/failure/soak tooling in `backend/load/` (real 3 backends + Redis 1+2+3 Sentinels + 3 mongod; see `B3_VERIFICATION.md` §2 for commands).
- FIX (performance, found by the 100-user run): `GET /documents` flushed EVERY active room on the instance (lock + durable fence + materialise per room). It now flushes only rooms of documents the caller can see (`collab.flushFor`). doc.list p95 6575 ms -> 204 ms at 100 users. Regression test `test/integration/listFlush.test.js` (red before: 9 locked operations for one list call; green after: <= 1).
- NEW `RUNBOOKS.md` (backend failure, Sentinel failover, Mongo failover, coordination outage, health verification, cold recovery).
- NOT changed: B2 fencing semantics, coordination, sockets, frontend.
- Measured, documented, NOT fixed: live clients can miss relays during a Redis outage (pub/sub at-most-once) and stay behind until they resync (F1); Sentinel will not promote if Sentinels return > 10 x down-after after the primary died (Redis behaviour, runbook'd).

## Phase 5B-2 - Redis Sentinel + durable MongoDB fencing
- NEW durable fencing authority: `Document.collabFence` (incremented with `w:"majority"` on every lock acquisition) and conditional single-document writes for log append, duplicate acknowledgement, materialize, compaction, seeding, restore and checkpoint (`services/fencing.js`, `services/lockContext.js`). Redis tokens never authorise durable writes.
- FIX: stale lock holders could acknowledge an old-epoch row, overwrite restored content via materialize, and bump the epoch / overwrite content via restore (demonstrated red first, `test/integration/fencing.test.js`).
- Restore is conditional on the epoch it read; optional `expectedRestoreCount` body field; stale restore/checkpoint answer HTTP 409.
- NEW Redis Sentinel support: `REDIS_SENTINELS`, `REDIS_SENTINEL_NAME`, `REDIS_PASSWORD`, `REDIS_USERNAME`, `REDIS_SENTINEL_PASSWORD`, `REDIS_SENTINEL_USERNAME`, `REDIS_STARTUP_TIMEOUT_MS` (ioredis; standalone `REDIS_URL` unchanged). Both modes together, a missing Sentinel name or a malformed address = startup error; no silent fallback.
- FIX: ioredis can leave a client in the terminal `end` state when `+switch-master` arrives while it is re-resolving the primary; clients are now supervised and reconnected (`test/integration/sentinelClientSupervisor.test.js`, red without the fix).
- `/ready` adds `coordination` (`single-instance|standalone|sentinel`) and requires the pub/sub subscriber to be ready.
- Tests: `sentinelFailover.test.js` (3 backends, 1+2+3 Redis, 3-member MongoDB replica set, real Sentinel promotions), `sentinelPremise.test.js`, `sentinelClientSupervisor.test.js`, `fencing.test.js`; helpers `redisSentinel.js`, extended `freeze-hook.js`.
- Fencing claims use `w:1`; token acquisition and committing writes use `w:"majority"`. B1 test `replset.test.js` (majority durability, one subtest) had its SETUP adapted - assertions unchanged - because token acquisition now stalls before any insert when no majority exists (B2_VERIFICATION.md 6.6).
- `.env.example` documents the coordination variables. Details, evidence and limits: `B2_VERIFICATION.md`.

## Phase 5B-1 - MongoDB replica-set resilience
- Real 3-member replica-set test harness and suite (`test/helpers/replset.js`, `test/integration/replset.test.js`): topology, normal operation, primary stepdown under concurrent writers, SIGKILL of the primary, revisions and restore after failover, majority loss and recovery, and durability of acknowledgements. Each failover test asserts its own evidence (process really dead, no-primary interval, mongod election counters/log, backend readiness, durable log contents).
- FIX: write concern is now explicit (`w:"majority"`, journaled) instead of inherited from the cluster default (`config/db.js`; env `MONGO_WRITE_CONCERN`, `MONGO_WTIMEOUT_MS`, `MONGO_SERVER_SELECTION_MS`).
- FIX: reads use readConcern "majority" so a re-sent update is never acknowledged as a duplicate of a row that is not majority-committed.
- README section "MongoDB replica sets and durability".

## Phase 5A - Docker, Compose, CI (container execution BLOCKED in the build sandbox)
- Production Dockerfiles (backend, frontend), nginx SPA + load-balancer configs, `docker-compose.yml` with MongoDB (auth, app user, volume), Redis (password, AOF, volume), two backends, frontend and lb; health checks, ordered startup, graceful stop, only the lb publishes ports; `.env.example`; GitHub Actions CI (backend, integration with no-skips rule, frontend + build, compose smoke).
- `qa/stack-smoke.js` and `qa/process-stack.js` (process-level topology test: 24 + 5 checks).
- FIX: graceful instance removal no longer strands document leases (`coordination.drain`, held-lease release, fail-closed `withLock` after shutdown); tests `integration/coordination.test.js`.
- FIX: comment click selects the live anchor range, not a memo up to 250 ms stale (intermittent browser-smoke failure).
- Images and compose were never built or run (Docker Hub blocked); see `PHASE_5A_VERIFICATION.md`.

## Phase 4 - multi-instance collaboration, roles UI, revision integrity, durable comment anchors

### Multi-instance (A)
- Redis lease lock + fencing sequence numbers (`CollabUpdate.seq`, partial unique index), log catch-up and `Document.collabMaterializedSeq`, Socket.io Redis adapter with cluster-wide revoke/delete, `/health` `/ready` `/metrics`, graceful shutdown, metrics registry.
- Real two-instance integration suite (real mongod + redis-server + two backend processes).

### Sharing and roles (B)
- Role selector per collaborator in the sharing dialog (edit / comment / view / make owner with confirmation); loading, success and error states; ownership transfer endpoint behaviour; live effect across instances.
- FIX: `collaborators.userId` now has `ref: "User"` (populate returned bare ids on real MongoDB).

### Revision integrity (B)
- Unique `(documentId, versionNumber)` index; `scripts/migrate-version-index.js` (rerunnable, non-destructive, rollback via audit log).
- Phase 3 integration assertion about the old non-unique version index was updated: the index is now unique (deliberate strengthening).

### Comment anchors (B)
- Yjs relative-position anchors with quote fallback; orphan state shown in the comments panel; legacy comments upgraded lazily.

### Operational readiness (C)
- New tests: in-process `/health` `/ready` `/metrics` + shutdown (9) and real-dependency observability (8): outage/recovery of Redis and MongoDB, SIGTERM shutdown, startup failures, single-instance mode, no secrets in responses.
- FIX: Redis outage crashed the backend (adapter publish rejection); publishes are now wrapped, counted (`redis_publish_failures_total`) and logged.
- FIX: SIGTERM shutdown hung and exited 1; sockets are now disconnected before waiting for the HTTP server to close.
- HTTP metrics middleware now counts `/health`, `/ready` and `/metrics` requests too.
- Docs: README multi-instance/operations sections, `PHASE_4_VERIFICATION.md`, HANDOFF.

### Tests
- Backend 99, real MongoDB 29 (23 + 6 index/migration), cluster 18, real-dependency observability 8, frontend 42, original smoke 32, Phase 2 smoke 51, cluster browser smoke 31.

## Phase 3 - real-time collaboration hardening

### Collaboration engine (backend)
- Replaced last-writer-wins `save-document` with Yjs. New `CollabUpdate` collection (append-only update log per document/epoch); server-side `collabService` (load, sync, apply, materialise, compact, epoch change).
- Socket protocol: `join-document`, `yjs-sync`, `yjs-update` (+ relayed `yjs-update`), `access-revoked`, `role-changed`, `document-deleted`, `document-restored`. `save-document` answers `{ok:false, code:"upgrade"}`; `send-changes`/`receive-changes` removed.
- Authorization re-read from the database on join, on every update, on role change, on member removal and on document deletion; periodic sweep (`SOCKET_REVALIDATE_MS`).
- New `PATCH /documents/:id/share/:userId` (owner changes a role; connected sockets are updated at once).
- Restore starts a new epoch (`restoreCount`); stale clients are refused with `code:"stale"` and can never merge old-epoch updates.
- Legacy Phase 2 documents are seeded into the log on first load (no data migration step).
- Revision numbering and Phase 2 version policy preserved; materialisation flushes before every content read.
- Helmet security headers, express-rate-limit on HTTP routes, token-bucket limits on sockets, JSON 404/error handler (no stack leaks), structured JSON logger that never logs content/tokens/emails.

### Frontend
- `lib/yQuill.js` (Quill <-> Y.Text binding applying remote changes as deltas), `lib/collabSession.js` (sync, batching, ack tracking, retry/backoff, epoch reset).
- "Saved" is shown only after server acknowledgement; editing continues offline and merges on reconnect.
- Draft recovery keeps its explicit Recover/Discard flow. Drafts now carry a merge base; recovering a stale draft MERGES the user's unsaved edits into newer server text (3-way rebase) and still takes a "Before recovering local draft" checkpoint first.
- Handles revoked access, role downgrade (editor becomes read-only live), document deletion and restore-by-someone-else.

### Behaviour changes
- Drafts are written only while edits are unconfirmed (saves are now near-immediate); the Phase 2 smoke check D1 was rewritten to create the unconfirmed window by blocking the connection.
- Editing, undo/redo and find/replace remain available while offline.

### Tests
- Backend 78 (fake models), real MongoDB integration 23, frontend 32, original smoke 32 (27 + 5 collaboration), Phase 2 smoke 51.

## Phase 2 - dashboard organisation, version history, autosave recovery

### Version history (backend)
- `Version` rows are immutable (schema-level `immutable`, no update/delete routes); they are removed only together with their document. Each has `kind` (`auto` | `checkpoint` | `restore`), optional `name` (<= 80 chars), `restoredFrom`, author, word/char counts, timestamps.
- Endpoints (mounted at `/documents`): `GET /:id/versions?limit&before`, `GET /:id/versions/:n`, `GET /:id/versions/:n/compare?to=current|<m>`, `POST /:id/versions {name}` (editor+), `POST /:id/versions/:n/restore` (editor+). Non-members get 404; viewers/commenters may read but not create/restore (403).
- Snapshot policy: autosave (content changed AND no revision yet or latest older than `VERSION_MIN_INTERVAL_MS`, default 5 min); session end (last editor leaves, content differs); pre-restore (current content kept first); checkpoint (always); restore (always). Blank documents never get automatic snapshots; identical content never duplicates. Writes are serialised per document (in-process lock).
- Revision numbers start at 1 (fixed: legacy `Document.version` default of 1 made the first revision "2").
- Word-level comparison (`diffWordsWithSpace`) with timeout and size limit (413), identical fast path; formatting-only changes are not reported.
- Restore creates a NEW revision, increments `Document.restoreCount` and broadcasts `document-restored`.
- Save protocol: `save-document` requires `epoch` (= restoreCount seen) - a stale client gets `{code:"stale"}` instead of overwriting a restore; `saveId` makes retries/duplicates idempotent (failed saves are not cached so they can be retried). Join ack returns `restoreCount`.

### Dashboard
- Star (`PUT /documents/:id/star`, per-user), duplicate (`POST /documents/:id/duplicate`: copy is owned by the caller, no collaborators/stars/history), snippet + word count in list, search over title and snippet, Starred filter, per-document busy/error feedback. Delete cascades to that document's versions and comments only.

### Editor
- History tab in the side panel (kind icon, name, author, relative time with full-date tooltip, word count, "Checkpoints only", load more, Save checkpoint for editors).
- Version viewer: Preview (read-only Quill) and Changes (inline diff: green insertions, red struck deletions, amber underline for replaced passages, stats; compare previous->this or this->current). Restore needs an explicit confirmation naming the revision and stating that it creates a new version and deletes nothing.
- Local draft backup (`lib/drafts.js`): written (400 ms debounce) while edits are unconfirmed, cleared only after a save ack with no pending edits or when the user discards it. On open, a draft is classified (identical / recover / stale); the editor stays locked behind a non-dismissible Recover / Discard dialog. A stale draft shows a warning and "Recover anyway" first saves a checkpoint "Before recovering local draft".
- Saves carry epoch + saveId; exponential retry (5 s .. 30 s); stale ack or `document-restored` adopts the server copy and stashes unsaved edits as a recoverable draft.

### Tests
- Backend 50 (Phase 1: 22; versions 20; dashboard 8). Frontend 15 (drafts 11, ui 4). Browser smoke: original 27 checks (hardened: "Unsaved changes" contains "saved" so status checks now match exactly) + new Phase 2 smoke 35 checks.

## Phase 1 - audit, AI removal, redesign, stabilisation

### Removed
- All AI: `/ai/*` routes, `aiService` (Ollama/Gemini), broken `aiController`, floating AI menu + preview dialog in the editor, `openai` dependency, AI env vars (`OPENAI_API_KEY`, `GEMINI_API_KEY`).
- Dead code: `commentController`, `App.css`, `index.css`, `logo.svg`, `reportWebVitals`, stale CRA test, old `CommentsSidebar`.

### Security / reliability (backend)
- Shared JWT middleware; per-document access middleware (`owner/editor/commenter/viewer`), 404 for non-members.
- Auth + authorisation added to `/comments/*` and `/export/*` (previously open). Comment author comes from the token.
- socket.io: JWT handshake, per-room authorisation, role-checked `send-changes`/`save-document`, server-derived identity, save acknowledgements, permission re-check on save, `cursor-remove`, 10 MB payload limit.
- `PUT/PATCH /documents/:id` whitelisted to `title`; create ignores client-supplied owner/collaborators; ObjectId validation; list endpoint omits content; `GET` returns caller `role`.
- Autosave no longer writes a version every 2 s (throttled to 5 min); atomic version counter.
- Exports render real formatting (HTML/Markdown/DOCX), escape HTML, sanitise filenames.
- Sharing: owner cannot invite self; new `GET /documents/:id/share` lists people with access.
- CORS restricted via `CLIENT_ORIGIN`; `/health`; `JWT_SECRET` required at start; `.env.example` added.

### Frontend
- New design system (`styles/tokens.css`): graphite surfaces, one blue accent, SF-style font stack, Lucide icons.
- App shell: collapsible workspace sidebar, compact top bar, formatting row, status bar, right panel (Outline / Comments), responsive drawers.
- Dashboard: library filters, search, sort, grid/list, skeletons, empty/error states, accessible delete confirmation.
- Editor: save/connection status pill, read-only for viewers, editing paused while offline then resynced, serialised acknowledged autosave with retry, `beforeunload` guard, undo/redo, strikethrough, links, indent, find & replace, word/character count, outline, comment composer + replies, share dialog with collaborator list/removal, page/continuous layout, dark/paper page, print styles, keyboard shortcuts dialog, image size guard.
- Fixed: autosave could overwrite a document with "Loading document..."; title could be blanked before load; Google button never rendered if the script loaded late; unstyled spinner; double document creation under StrictMode.
- Dialogs, menus, toasts replace `alert`/`confirm`.

### Tests
- Backend: 22 `node:test` tests (HTTP access control, sharing, comments/replies, exports, converters, two-client socket collaboration).
- Frontend: 4 Jest tests; headless-browser smoke script (27 checks) documented in `PHASE_1_VERIFICATION.md`.

## Phase 6 (WIP-3)
- Added: isolated PDF renderer service; cookie-based session refresh with rotation/reuse detection, CSRF, memory-only access token; required single-use expiring Google nonce (explicit 10-min age check); build-time CSP; conditional HSTS; HA Compose overlay and failover test; dependency overrides (frontend), puppeteer-core moved to optional/renderer.
- Fixed: `disasterRecovery` Redis data-loss test was racy because its clients ignored the server's `collab-resync` (test harness only; 12/12 after fix).

## Phase 6 (WIP-4)
- Added `qa/ha-resilience.js` (backend loss, component restarts, full-stack stop and SIGKILL, 54/54 on substitute images). Final backend regression 245/245 (0 skipped), frontend 53/53, production build OK. Docs consolidated (stale localStorage/Chromium/"images never built" statements corrected).
