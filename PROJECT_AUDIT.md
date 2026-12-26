# Project Audit (baseline, before Phase 1 changes)

Input archive: `Online-Document-Editor copy.zip` (a git repo, ~11 MB, includes `node_modules`-free source, a committed `frontend/build/`, `__MACOSX` junk and two real `.env` files).
A pristine copy of the extracted original was kept as the baseline for this audit.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (Create React App 5), react-router 7, Quill 2 (`snow` theme), quill-cursors, socket.io-client, CSS Modules |
| Backend | Node 18+, Express 5, Mongoose 9 (MongoDB), socket.io 4, jsonwebtoken, google-auth-library |
| Auth | Google Sign-In (ID token) -> backend verifies -> issues a JWT (Phase 5: 7-day token in `localStorage`; **Phase 6: 15-min access token held in memory + HttpOnly `ode_rt` refresh cookie with rotation**) |
| Editor engine | Quill 2 delta documents stored as JSON (`Document.content`) |
| Collaboration | **socket.io rooms broadcasting Quill deltas** (not Yjs, despite the README). Presence, typing indicator and remote cursors via socket events |
| Persistence | MongoDB: `User`, `Document`, `Version`, `Comment` |
| Export | `/export/:id/{pdf,docx,markdown}` (html-pdf-node/puppeteer, docx) - plain text only |
| Build/deploy | Dockerfiles + `docker-compose.yml` (nginx for the SPA) |
| Tests | One stale CRA smoke test (`App.test.js`, looks for "learn react"); backend has no tests |

## Baseline results

- `frontend`: `npm run build` succeeds. `npm test` **fails** (stale CRA test; also App needs router/auth context).
- `backend`: installs only with `PUPPETEER_SKIP_DOWNLOAD=1` in restricted networks (old `puppeteer@10` downloads Chromium on install). No test script.
- MongoDB is not available in the audit sandbox (binary downloads blocked), so backend + collaboration could **not** be exercised against a real database in this phase.

## Existing functionality

Working: Google login, dashboard (owned / shared, grid/list, delete), editor with Quill toolbar (headings, font, lists, bold/italic/underline, colour/background, sub/superscript, align, image, blockquote, code-block, clean), live delta sync, presence avatars, typing indicator, remote named cursors, 2 s autosave, title autosave, sharing by email (viewer/editor), anchored comments with replies endpoint (reply UI missing), PDF/DOCX/MD export buttons, A4 page-gap rendering.

Present but partial: version history (a `Version` row is written on every save; **no UI to list/restore**), comment replies (API only), viewer role (stored but **not enforced anywhere**), `commenter` role (in schema, never grantable).

## AI-related code (all removed in Phase 1)

| Where | What |
|---|---|
| `backend/src/services/aiService.js` | Ollama (`localhost:11434`) with Gemini 2.5 Flash fallback; rewrite/summarize/grammar prompts |
| `backend/src/routes/aiRoutes.js`, `controllers/aiController.js` | `/ai/rewrite`, `/ai/summarize`, `/ai/grammar` (controller was already broken: imported a non-existent `rewrite`) |
| `backend/src/server.js` | `app.use("/ai", ...)` |
| `backend/package.json` | unused `openai` dependency |
| `backend/.env` | `OPENAI_API_KEY`, `GEMINI_API_KEY` (**real keys were present in the ZIP - rotate them**) |
| `frontend/src/TextEditor.js` | floating AI menu (Rewrite / Summarize / Fix Grammar), AI preview dialog, "AI is thinking..." indicator, `handleAiAction/Accept/Reject`, state |
| `frontend/public/logo512.png` | matched text search only as binary noise (no AI content) |

## Defects found (prioritised)

**Critical / security**
1. `/export/*` and `/comments/*` have **no authentication or authorisation** - anyone with a document id can read content/comments; comment `userId` was trusted from the request body.
2. socket.io has **no authentication**: any client can join any document room, send changes, save arbitrary content (`save-document`) and spoof `user`/`userId`.
3. `PUT/PATCH /documents/:id` pass the whole request body to `findOneAndUpdate` (mass assignment of `owner`, `collaborators`, `content`).
4. `viewer` role is never enforced (server or client).
5. Real secrets (`MONGO_URI` with credentials, `JWT_SECRET`, Google/OpenAI/Gemini keys) shipped in the archive's `.env` files.
6. PDF export injects document text into HTML unescaped; `Content-Disposition` filename built from the raw title.

**High / data safety**
7. Autosave timer starts before the document is loaded: it can save the placeholder text *"Loading document..."* over the real document (slow network or load failure), and also emits saves for the id `"new"`.
8. Autosave fires every 2 s on every client **even when nothing changed** and writes a new `Version` row each time (unbounded history growth).
9. No save acknowledgement / error surface; failures were silently `console.error`-ed.
10. `index.css` is never imported (only `styles.css`), so `.spinner`/`.full-page-center` were unstyled.
11. Dashboard identified owned vs shared documents with loose comparisons; destructive delete used `window.confirm`; errors used `alert()`.
12. A4 pagination is hard-coded to 816 px wide pages - unusable on narrow screens.

**Medium / hygiene**
13. Dead code: `commentController.js`, `exportService.js` (pandoc), `config/redis.js`, `App.css`, `index.css`, `logo.svg`, unused deps (`redis`, `ioredis`, `@socket.io/redis-adapter`, `y-websocket`, `yjs`, `node-pandoc`). Left in place except AI code (see `HANDOFF.md`).
14. README describes Yjs but collaboration is delta broadcast over socket.io.
15. `frontend/build/` and `.DS_Store` / `__MACOSX` committed or shipped in the archive.
16. Legacy `ReactDOM.render` (React 17 API) on React 18.

## Verification limits

No MongoDB / Google credentials in the sandbox -> end-to-end flows were verified with unit/integration tests that stub the Mongoose models, plus a headless-browser pass over the UI with a mocked API. See `VERIFICATION_PHASE1.md`.

## Addendum (end of Phase 1)

- **Git history contains a hard-coded MongoDB Atlas connection string** (old `mongoose.connect("mongodb+srv://...")` commits). The Phase 1 ZIP therefore **excludes `.git`**. Rotate that database password and the OpenAI/Gemini/JWT/Google secrets that were in `backend/.env`.
- Defects 1-12 above are fixed in Phase 1 (see `CHANGELOG.md`); items 13-16: 13 partly (dead files removed, unused deps kept), 14 fixed (README rewritten), 15 fixed, 16 fixed.

## Addendum (end of Phase 2)

- Phase 2 added version history, dashboard star/duplicate, and draft recovery (see `CHANGELOG.md`, `PHASE_2_VERIFICATION.md`).
- Server-side authorization re-audited for every new endpoint (versions, compare, restore, star, duplicate, cascade delete): covered by tests, incl. non-member 404, viewer/commenter 403, duplicate not inheriting sharing, cascade delete scoped to one document id.
- Remaining from earlier audit: items 1-3, 5-8 of `HANDOFF.md` "Incomplete / known issues". New limits: no real-MongoDB integration test; in-process lock is single-instance only; version-number index is non-unique.

## Addendum (end of Phase 3)

- Closed: last-writer-wins on `save-document`; sockets keeping access after revocation/downgrade; no HTTP/socket rate limiting; no security headers; missing JSON error handler; no real-MongoDB test.
- Real-MongoDB tests (23) now run against mongod 7.0.34 (conda-forge build, local). Unique indexes (e.g. `googleId`) are untouched.
- Remaining limits: single backend instance only (in-process per-document lock and in-memory rooms); version-number index non-unique; compare is text-only; comment anchors drift under concurrent edits; PDF export, Google sign-in and Docker not exercised; real-MongoDB tests only against one mongod version; browser smokes use the in-memory harness, not MongoDB.

## Addendum (Phase 4, Checkpoints A, B and C)

- Closed: single-instance limit (now two real instances demonstrated against shared MongoDB + Redis, incl. fencing and Redis outage); non-unique revision index; comment anchors that were raw offsets; missing role-management UI.
- New defect found and fixed: `Document.collaborators.userId` lacked `ref:"User"`, so the real-MongoDB share list returned bare ids (sharing dialog could not label or remove people). Found only because the browser cluster smoke ran against real MongoDB; the in-memory models had masked it since Phase 1.
- Checkpoint C defects found by the new real-dependency tests and fixed: (1) a Redis outage crashed the backend through an unhandled rejection in the socket.io Redis adapter's publish; (2) SIGTERM graceful shutdown hung and force-exited with code 1 because websockets were not disconnected before waiting for the HTTP server. Neither was visible to mocked tests. Health/readiness/metrics now have dedicated tests (9 in-process, 8 real-dependency).
- Still open: Redis is a single point of failure for writes (fails closed); lease TTL assumptions (pauses longer than the TTL are survivable only because of the seq fence); rolling upgrade from Phase 3 requires draining Phase 3 instances first (legacy log rows have no `seq`).
- Unverified in Phase 4: more than two instances, Redis Sentinel/Cluster, MongoDB replica sets, real multi-host networking, load/soak, PDF export, Google sign-in, Docker. The migration script has only run against test databases.

## Addendum (Phase 5A)
- Defect found and fixed: a gracefully stopped instance left document leases in Redis (blocking other instances for up to `LOCK_TTL_MS`); found by the end-to-end stack smoke, not by the earlier SIGTERM test (timing dependent). Deterministic regression test added against a real Redis.
- Defect found and fixed: comment click used memoised positions up to 250 ms stale; intermittent in the two-backend browser smoke (3 of 9 runs, also on unmodified Phase 4 source). The Phase 4 report of 31/31 was true for the runs made but the test was flaky.
- Unverified: container images, compose runtime, the CI workflow on GitHub, PDF export in the image (needs LaTeX).

## Addendum (Phase 5B-1)
- Defect found and fixed: durability depended on the cluster's default write concern; with w:1 an acknowledged update was lost when the primary died (demonstrated, then fixed with an explicit majority write concern).
- Defect found and fixed: a re-send could be acknowledged as a duplicate of a row that existed only on the primary (read concern "local"); fixed with readConcern "majority". This window needed an instance crash, a majority-pending write and a client re-send; it was demonstrated deterministically, not by luck.
- Corrected assumptions: the first version of the replica-set tests passed while proving less than claimed (its stepdown overlapped no write; a paused secondary still received replication data; two assertions were tautological). They were rewritten to assert real evidence.
- Unverified: network partitions, arbiter/hidden members, sharding, MongoDB versions other than 7.0.34, more than three members.


## Addendum (Phase 5B-2)
- Defect found and fixed: stale lock holders could persist/acknowledge old-epoch rows, overwrite restored content (materialize) and bump the epoch (restore). Fixed with a durable MongoDB fencing token and conditional single-document writes.
- Defect found and fixed: ioredis leaves clients in terminal `end` after a failover race; coordination was lost until restart. Fixed with a supervisor, covered by a deterministic test.
- Verified against real processes: 1 Redis primary + 2 replicas + 3 Sentinels (authenticated), 3 mongod, 3 backends; actual Sentinel promotions, a failover that really lost an acknowledged lock key, fail-closed with no primary discoverable.
- Corrected assumptions: two harness defects (falsy index 0; Sentinels may promote twice in a row) produced failures that were not application bugs; both were diagnosed from Sentinel logs, not retried.
- Unverified: network partitions, multi-host, Docker, TLS/ACL, Redis != 7.0.15, mixed-version fleets, performance cost of the fence (B3).

## Addendum (Phase 5B-3)
- Measured on one 2-vCPU machine only: 100 concurrent editors across same-doc/independent/mixed workloads with 0 acknowledged-update loss; 12 failure scenarios under load (backend kill, lock-holder kill, Redis primary kill, Sentinel outage, replica restarts, Mongo stepDown and primary kill, client disconnects, rolling restart, full outage) with 0 acknowledged-update loss and 0 unauthorized writes; 30 min 5 s soak with 5 injected failures and 0 loss.
- Defect found and fixed: `GET /documents` flushed all active rooms (O(rooms) locked writes per list call): doc.list p95 6.6 s -> 0.2 s at 100 users; regression test added (red then green).
- Open finding F1 (not fixed): pub/sub at-most-once means connected clients can stay stale after a Redis outage until they resync (1 occurrence in the matrix, 0 in the soak). Nothing acknowledged is lost.
- Sentinel property (not an app defect): no promotion if Sentinels return later than ~10 x down-after after the primary died; fail-closed behaviour verified; operator restore documented.
- Claims NOT made: production readiness, capacity on real hardware, behaviour beyond 30 min or beyond 100 editors, multi-host/network-partition behaviour, browser clients under load.

## Addendum (Phase 5C)
Defects found by testing and fixed: Google sign-in skipped the audience check when GOOGLE_CLIENT_ID was unset, accepted unverified emails, returned a misleading 401 on email collisions, and there was no server-side logout (JWTs lived 7 days); comment relocation after a restore drifted by one character per embed; a first F1 fix attempt introduced a resend-after-forbidden regression that an existing test caught. F1 (stale clients after a lost relay) is closed with three independent recoveries.
Not verified: real Google sign-in (no credentials), browsers, tables (no feature), production load with the new per-request session lookup.

## Addendum (Phase 5D - final audit; nothing from earlier addenda is removed)
* Fixed and tested (red on 5C first): PDF SSRF, socket connect limiter shared by all users behind a proxy, non-atomic legacy ownership PATCH, flush-before-authorise. Added: production config refusal, constant-time metrics token, sync rate bucket, Google single-use nonce (optional by default).
* Still open or unverified, carried forward: real Google OAuth flow and real-provider nonce behaviour; token in `localStorage` (7 d, no rotation) [CLOSED in Phase 6]; live socket on another instance survives a logout whose Redis pub/sub message is lost; share add/remove/role-change owner race (low); no total-history cap per document; per-instance rate limits; no TLS/HSTS/CSP shipped; Compose topology single-node and never executed; GitHub Actions never run; multi-host partitions; remaining npm advisories (backend 11 in unused puppeteer-core helpers, frontend 38 mostly CRA tooling); `--no-sandbox` Chromium; performance only measured at 25-50 simulated editors on one 2-vCPU host.
* Measured: per-request session check +~0.5-1.3 ms p50 (one extra DB read); idle anti-entropy about 12 Mongo ops per sync per client per 30 s; no A/B regression in throughput/ack latency vs B3 at the tested load.
* Verified by running (real MongoDB/Redis/Sentinel/Chromium): see `PHASE5D_VERIFICATION.md` sections 6 and 4. Verified only with stubs: Google token verification (locally signed tokens, stubbed certificates).

## Phase 6 update
Production hardening status: renderer isolation, memory-only access tokens + HttpOnly refresh cookies, CSRF, nonce-required Google sign-in, CSP/HSTS, dependency overrides, and an HA Compose overlay were added and tested (see PHASE6_RESUME.md / PHASE6_SECURITY_AUDIT.md / PHASE6_DEPENDENCY_AUDIT.md). The intermittent `disasterRecovery` failure was a test-harness race (fixed). Not claimed production-ready: shipped Dockerfiles unbuilt here, no TLS, real Google unverified.

Phase 6 evidence of record: `PHASE6_RESUME.md`, `evidence/phase6/`. HA stack: failover 15/15, resilience 54/54 (substitute images); backend 245/245, frontend 53/53.

Phase 6 status: application-level and substitute-image testing substantially complete; shipped-image verification blocked by registry access; an external verification package was prepared (docs/phase6-external-verification/) but has NOT been run. Not production-ready.
