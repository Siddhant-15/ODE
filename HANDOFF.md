# HANDOFF - Phase 3 complete, Phase 4 next

**Current phase:** Phase 2 (dashboard organisation, version history, autosave recovery) DONE and verified as far as the sandbox allowed (see `PHASE_2_VERIFICATION.md`). **Next:** Phase 3 - real-time collaboration hardening. Do not rebuild; extend.

## Architecture
- `backend/src`: `server.js` (exports `createApp`, `createHttpServer`), `routes/{auth,documentRoutes,versionRoutes,share,comments,export}`, `middleware/{auth,documentAccess}.js`, `services/{access,textStats,versionService,documentStore,diffService,deltaConverters}.js`, `sockets/collaborationSocket.js`, `models/{Document,Version,...}`.
- `frontend/src`: `TextEditor.js` (orchestrator: load, socket, save protocol, drafts, restore handling), `DocumentsDashboard.js`, `components/{HistoryPanel,VersionViewer,RecoveryDialog,SidePanel,AppSidebar,...}`, `hooks/useDocuments.js`, `lib/{api,drafts,textOf,format,...}`.
- Content = Quill delta JSON in `Document.content`. Realtime = socket.io rooms relaying deltas (NOT Yjs).

## Key Phase 2 invariants (do not break)
1. `Version` rows are immutable; restore appends a `restore` revision, never edits/deletes. Only document deletion cascades.
2. `save-document` needs `epoch` (== `Document.restoreCount`) and should carry a `saveId`; mismatch => `{ok:false,code:"stale"}`. Restore bumps `restoreCount` and emits `document-restored`.
3. Local drafts (`ode_draft_v1:<docId>`) are cleared only after a server-confirmed save with no pending edits, or by explicit Discard. A draft is never applied automatically.
4. Snapshot policy lives in `versionService.autoSnapshot` (min interval env `VERSION_MIN_INTERVAL_MS`, default 5 min); writes serialised by `withLock`.
5. Every `/versions`, `/star`, `/duplicate` route goes through `requireAuth` + `withDocumentAccess`; keep server enforcement independent of UI.

## Known issues / limitations
1. No real MongoDB integration test exists (backend tests use in-memory stand-ins for Mongoose models: queries, populate, `$inc`, `returnDocument`, indexes are unverified against real Mongo).
2. Locking is in-process: single backend instance only. Version-number index is non-unique (legacy data could contain duplicates).
3. Comparison is text-only (formatting-only changes not shown); very large documents return 413 from compare.
4. Edits typed within the debounce window can be lost when someone else restores (they are stashed as a draft when detected, then offered for recovery).
5. Collaboration is still delta relay + last-writer-wins full-document saves (Phase 3). An already-joined socket can relay deltas after role removal until reconnect.
6. Comment anchors drift when earlier text changes; comment resolve/delete missing; `commenter` role cannot be granted from the UI.
7. (HISTORICAL, Phase 1 note; helmet/rate limits came later and the localStorage/7-day JWT item was closed in Phase 6.) PDF export, Google sign-in, Docker were not exercised then.
8. Unused legacy deps remain (`redis`, `ioredis`, `@socket.io/redis-adapter`, `y-websocket`, `yjs`, `node-pandoc`).
9. Rotate secrets that were in the original upload (`.env`, git history). This ZIP has no `.env` and no `.git`.

## Phase 3 suggested scope
Server-side persistence of deltas or Yjs (merge instead of last-writer-wins), role re-checks on relay, reconnect/offline merge, presence polish, rate limiting, real-MongoDB integration tests (mongodb-memory-server or docker), unique version index migration.

## Commands
`cd backend && PUPPETEER_SKIP_DOWNLOAD=1 npm ci && npm test` | `cd frontend && npm ci && CI=true npm test -- --watchAll=false && CI=true npm run build`.
Browser harness: build frontend; `cd backend && node test/e2e-server.js`; `node qa/browser-smoke.js`; restart harness; `node qa/browser-smoke-phase2.js` (needs playwright). Stop harness with `fuser -k 3000/tcp 3001/tcp`.


## Phase 3 state (read first)

- Collaboration = Yjs. Server: `backend/src/services/collabService.js`, `backend/src/sockets/collaborationSocket.js`, model `CollabUpdate`. Client: `frontend/src/lib/yQuill.js`, `collabSession.js`, `TextEditor.js`.
- Invariants: persist before ack/relay; memory never ahead of DB (failed write discards the room); authorization re-read per update; epoch = `Document.restoreCount`, a stale client must start a fresh `Y.Doc`; `Document.content` is a materialised view (flush before reading).
- Do not reintroduce `save-document`; do not apply `sanitize:false` when seeding Y.Text (drops trailing newline).
- Tests: `npm test` (fake models), `MONGOD_BIN=... node --test test/integration/mongo.test.js` (real MongoDB), frontend `CI=true npx react-scripts test --watchAll=false`, smokes in `qa/` (fresh harness for each; stop with `fuser -k 3000/tcp 3001/tcp 3002/tcp`).
- Limits: single instance; see `PROJECT_AUDIT.md` addendum and `PHASE_3_VERIFICATION.md` "Limitations".

## Phase 5B state: B1 (MongoDB replica-set resilience) DONE and verified. B2 (Redis Sentinel), B3 (3+ instances), B4 (failure matrix) NOT started.

See `PHASE_5B_VERIFICATION.md` (B1 section). Checkpoint ZIP: `/home/claude/online-document-editor-phase5-checkpoint-b1.zip` (size/SHA-256 in `/home/claude/online-document-editor-phase5-checkpoint-b1.zip.sha256` and the delivery report). Baseline was the 5A checkpoint ZIP (SHA-256 `2e5cefe1...f9598`, verified). Phase 5A container execution is still BLOCKED (Docker Hub); unchanged.
- New: `backend/test/helpers/replset.js` (real 3-member replica set: start, stepDown, stepUp, kill with evidence, pause, restart, primary timeline sampler, election metrics, state-transition log parsing), `backend/test/integration/replset.test.js` (9 subtests), `Cluster.useMongoUri`. `npm run test:integration` now includes it (about 4-5 minutes).
- DEFECT 1 (fixed): the app inherited the cluster's default write concern. With the default weakened to w:1 an update that existed only on the primary was acknowledged as saved. `config/db.js` now requests `w:"majority"`, `journal:true` explicitly (`MONGO_WRITE_CONCERN`, `MONGO_WTIMEOUT_MS`, `MONGO_SERVER_SELECTION_MS`).
- DEFECT 2 (fixed): reads used readConcern "local". After an instance crashed holding a majority-pending row, a client re-send to another instance was acknowledged as a duplicate of a row that existed on the primary alone, and was lost with that primary. Reads now use readConcern "majority". Regression test: `acknowledged means majority-durable` (2 subtests; both failed before the fixes, with the demonstrated `FALSE ACKNOWLEDGEMENT`).
- Observed behaviour (real failovers): stepdown election ~0.1-0.5 s, in-flight writes ride it out (retryable writes), SIGKILL of the primary: ~11 s no-primary gap, the update sent meanwhile waits and is then acknowledged and durable, `/ready` is 503 during the gap; majority lost: updates are never acknowledged (`persist` after ~10-40 s), readiness 503, automatic recovery (~10 s after members return, no backend restart); revision numbers unique and gap-free through stepdown and kill; restore after failover works (new epoch on both instances).
- Test-environment notes: SIGSTOP does NOT stop replication (bytes already in the secondary's socket buffer are applied after SIGCONT): use SIGKILL of secondaries to create an unreplicated row. `replSetStepUp` right after restarting members needs retries. Never `pkill -f` a pattern that appears in your own command line.
- Limits: one machine, mongod 7.0.34, 3 members only (no arbiter/hidden/delayed members, no sharding, no transactions), no network partitions (processes killed/stopped, not firewalled), no write concern wtimeout tested, 2 backend instances (3+ is B3), Redis is a single non-HA instance until B2.
- Final B1 results (staged tree `/home/claude/p5b/stage`): replica-set suite 11/11 three consecutive times, backend 99, mongo+index 29, cluster 18, observability 9, coordination 5, frontend 42, build ok, smokes 32/51/31, process-stack 24+5. Full table, regressions accounting and evidence: `PHASE_5B_VERIFICATION.md`. The extracted ZIP was diffed against the staged tree, not tested.
- Next: B2 (Redis Sentinel: real redis-server primary + 2 replicas + 3 sentinels with auth; lock safety/fencing across failover; the node-redis client needs Sentinel support, `coordination.js` currently connects to one URL), then B3, B4. Do not start 5C.

## Phase 5 state: Checkpoint 5A (Docker, Compose, CI) - DONE except container execution (BLOCKED). 5B/5C/5D NOT started.

See `PHASE_5A_VERIFICATION.md`. Checkpoint ZIP: `/home/claude/online-document-editor-phase5-checkpoint-a.zip` (size and SHA-256 in `/home/claude/online-document-editor-phase5-checkpoint-a.zip.sha256` and the delivery report; a ZIP cannot contain its own hash). Phase 4 release ZIP is untouched.
- Added: `backend/Dockerfile`, `frontend/Dockerfile` + `nginx.conf`, `docker-compose.yml` (mongo+auth, redis+password, backend1, backend2, frontend, nginx lb), `deploy/*`, `.env.example`, `.github/workflows/ci.yml`, `qa/stack-smoke.js`, `qa/process-stack.js`, README Docker section.
- **BLOCKED: no image was built and compose was never run** (Docker Hub denied by the sandbox egress policy; not circumvented). The same topology was verified as plain processes (24/24 + 5/5). First thing to do on a machine with registry access: `docker compose -f docker-compose.yml -f deploy/docker-compose.smoke.yml up -d --build --wait`, then `qa/stack-smoke.js` (see the CI `images` job). The CI workflow has never been executed by GitHub.
- Fixed Phase 4 defects: (1) graceful instance removal stranded a document lease for `LOCK_TTL_MS` (shutdown now drains in-flight locked operations, releases its own held leases, and `withLock` fails closed after shutdown); (2) clicking a comment right after a remote edit selected slightly stale text (anchor now resolved at click time; it made the cluster browser smoke intermittently fail).
- New tests: `test/integration/coordination.test.js` (real Redis, 5), extra SIGTERM lease assertions and one more instance-removal test in `test/integration/observability.test.js` (now 9). `npm run test:integration` runs mongo, versionIndex, cluster, observability, coordination.
- Known 5A limits: PDF export through pandoc needs LaTeX that the image lacks (5C), single Redis/Mongo (5B), no TLS termination, images pinned by tag not digest.
- Next: verify 5A containers where registry access exists, then Checkpoint 5B (Redis Sentinel, MongoDB replica set, >= 3 backends). Do not start 5B before the compose run is confirmed or the user accepts the substitute.

## Phase 4 state: COMPLETE (Checkpoints A, B and C). Phase 5 NOT started.

**Release:** `/home/claude/online-document-editor-phase4.zip`. A ZIP cannot contain its own hash, so its exact size and SHA-256 are in `/home/claude/online-document-editor-phase4.zip.sha256` and in the final delivery report. Checkpoint B ZIP (457,304 bytes, SHA-256 `6b8cf112...ee94f0`) is preserved untouched. Full verification record: `PHASE_4_VERIFICATION.md`.

**Checkpoint C (this release)**
- Added dedicated operational tests: `backend/test/observability.test.js` (9, in-process) and `backend/test/integration/observability.test.js` (8, real mongod/redis/backend processes: healthy instance, Redis outage + recovery, MongoDB outage + recovery, SIGTERM graceful shutdown, startup with unreachable MongoDB / Redis, single-instance mode). Responses were checked to leak no secrets or connection strings.
- DEFECT FIXED 1: a Redis outage crashed the backend (the socket.io Redis adapter's un-awaited `publish` produced an unhandled rejection). `coordination.init()` now returns a publisher wrapper that counts/logs failures (`redis_publish_failures_total`). Clients recover missed broadcasts via `yjs-sync`.
- DEFECT FIXED 2: SIGTERM shutdown hung and hit the hard-exit (code 1) because it awaited `server.close()` before disconnecting websockets. Order is now: stop accepting, disconnect sockets, close idle connections, flush rooms to MongoDB, close io, await HTTP close, close Redis, close MongoDB, exit 0.
- HTTP metrics middleware moved ahead of `/health` so every request is counted.
- Redis failure never falls back to a local lock when `REDIS_URL` is set (tested); a writer that lost its fence is rejected by the unique `seq` index (tested with SIGSTOP/SIGCONT on a real process).

**Deployment and migration cautions**
- Run `node backend/scripts/migrate-version-index.js` (report mode) against a RESTORED COPY of a `mongodump` first; `--apply --renumber` only after reviewing duplicates; `--rollback` undoes renumbering. Never run `--apply` on production without a backup. Details: `PHASE_4_VERIFICATION.md` section 6.
- Drain all Phase 3 instances before starting Phase 4 ones (legacy rows have no `seq`, Phase 3 does not take the Redis lock).
- Redis is a single point of failure for collaboration writes (fails closed). Use an HA Redis. Set `METRICS_TOKEN` if `/metrics` is reachable outside the cluster network.
- `/ready` for load-balancer/orchestrator readiness; `/health` for liveness only. Give the orchestrator a termination grace period > `SHUTDOWN_TIMEOUT_MS` (15s default).

**Recommended next steps (Phase 5 candidates)**: HA Redis (Sentinel/Cluster) and MongoDB replica-set testing, load/soak and >2 instance tests, Docker image + compose, CI pipeline running the cluster suites, PDF export and Google sign-in end-to-end verification, comment-anchor handling for tables/embeds, ownership-transfer acceptance flow, structured log shipping/alerts on the exposed metrics.


**Checkpoint A - multi-instance collaboration** (`backend/src/services/coordination.js`, `collabService.js`, `sockets/collaborationSocket.js`, `server.js`)
- Redis lease lock per document (`SET NX PX`, renewed, compare-and-delete release) on top of the in-process queue. No `REDIS_URL` = single-instance mode (logged as a warning). Redis down = lock acquisition fails closed (never "run unlocked").
- Fencing: every `CollabUpdate` row has `seq` (= last seq + 1, allocated by the lock holder). Partial UNIQUE index `{documentId, epoch, seq}`. A paused ex-lock-holder that wakes up hits E11000 -> `code:"persist"`, not acknowledged, room discarded; the client re-sends via `sync()` under a fresh lock. Legacy Phase 3 rows have no `seq` (partial index) and are loaded in `_id` order.
- Every locked operation re-reads `Document.restoreCount` (epoch) and catches the room up with rows `seq > room.seq`, so rooms on different instances stay coherent; restore bumps the epoch and other instances notice on their next locked call.
- `Document.collabMaterializedSeq` records how much of the log `Document.content` already reflects, so any instance can materialise another instance's edits (and an instance that died with unmaterialised edits loses nothing).
- Sockets: `@socket.io/redis-adapter`; cluster-wide revoke/role-change/delete via `io.serverSideEmitWithAck("ode:revalidate"|"ode:close")`; presence via `fetchSockets`; session-end snapshot only when no instance has editors left.
- `/health` (liveness), `/ready` (Mongo + Redis + not shutting down), `/metrics` (JSON, or `?format=prometheus`; optional `METRICS_TOKEN`), graceful shutdown on SIGTERM/SIGINT (`startServer().shutdown`).
- Tests: `backend/test/integration/cluster.test.js` spawns REAL mongod, redis-server and two backend processes (needs `MONGOD_BIN`, `redis-server` on PATH or `REDIS_BIN`).

**Checkpoint B**
- Role dropdown in the sharing dialog (`ShareModal.js`): Can edit / Can comment / Can view / Make owner (with confirmation). `PATCH /documents/:id/share/:userId` now also accepts `role:"owner"` (transfer to an existing collaborator; previous owner becomes editor); owner-only; the owner's own role cannot be changed; unknown member -> 404.
- BUG FIXED (existed since Phase 1, hidden by the in-memory test models): `Document.collaborators.userId` had no `ref:"User"`, so on a real MongoDB `populate` returned bare ids and the sharing dialog could neither show names nor remove people.
- Revision numbers: UNIQUE index `{documentId, versionNumber}` (replaces the old non-unique `-1` index). `backend/scripts/migrate-version-index.js` (report / `--apply` / `--apply --renumber` / `--rollback`; never deletes; logs to `versionmigrationlog`). Apply it BEFORE deploying to a database written by Phase 1 code. `startServer` warns (`version.unique_index_missing`) and sets metric `version_unique_index=0` when absent.
- Comment anchors: `Comment.anchor {start,end,epoch}` = Yjs relative positions (base64) + `quote`. Browsers send anchors made from their own Y.Doc (`frontend/src/lib/commentAnchor.js`); the server resolves them against the room when listing (`GET /comments/:doc` returns live `position`/`orphaned`). After a restore (new epoch) the quote is searched near the old position and the comment is re-anchored, else flagged `orphaned` (kept, with its quote and replies). Legacy comments are anchored lazily from their stored range on first read.

**Run everything**
- `cd backend && npm test` (99) | `MONGOD_BIN=... node --test test/integration/mongo.test.js test/integration/versionIndex.test.js` (29) | `MONGOD_BIN=... node --test test/integration/cluster.test.js` (18 incl. parent) | `MONGOD_BIN=... node --test test/integration/observability.test.js` (8) | `cd frontend && CI=true npx react-scripts test --watchAll=false` (42) | `CI=true npm run build`
- Smokes (single-process harness, fresh each): `node qa/browser-smoke.js` (32), `node qa/browser-smoke-phase2.js` (51). Cluster browser smoke: `NODE_PATH=$(npm root -g) MONGOD_BIN=... node qa/browser-smoke-cluster.js` (31; builds `frontend/build-cluster-{0,1}`, do not ship them).

**Final test results (working tree, then clean staged copy): see `PHASE_4_VERIFICATION.md` sections 9-10.** Counts: backend 99, MongoDB+index 29, cluster 18, real-dependency observability 8, frontend 42, smokes 32 / 51 / 31.

## B2 pointer (Phase 5B-2: Redis Sentinel + durable fencing) - COMPLETE as a checkpoint

Read `B2_VERIFICATION.md` (model, semantics, evidence, limits). Checkpoint: `online-document-editor-phase5-checkpoint-b2.zip`. B1 verification was inherited from the work-in-progress ZIP (SHA-256 `3cab53a8...1f75`), not re-verified from a separate B1 ZIP. B3 (load/soak) is NOT started. Not claimed: Docker/Compose, production readiness, multi-host or partition resilience.

Invariants added by B2 (do not break):
1. Every durable collaboration/restore write must be conditional on `collabFence` (+ epoch) via `services/fencing.js`; Redis lock/token values never authorise a write. Writes outside a lock context fail closed when Redis is configured.
2. Sentinel/standalone clients are supervised (`coordination.supervise`); do not remove it (ioredis `end` race).
3. Test env: `MONGOD_BIN` (conda-forge `mongodb=7.0`) and `redis-server` on PATH. Per-instance backend log level is `LOG_LEVEL`, not `CLUSTER_LOG_LEVEL`.

## B3 pointer (Phase 5B-3: load, stress, soak, failure injection) - COMPLETE as a checkpoint

Read `B3_VERIFICATION.md` (results, limits, untested assumptions) and `RUNBOOKS.md`. Checkpoint: `online-document-editor-phase5-checkpoint-b3.zip`.
Tooling: `backend/load/{lib,loadtest,progressive.sh,failures,soak,soaksummary,summarize}.js|sh`; results in `evidence/b3/`. Run with `MONGOD_BIN` set (without it the integration tests SKIP and print `pass 0` - that is not a pass).
Rules learned: never run two heavy experiments at once (2 vCPU); `rs.primaryIndex()` depends on Sentinels (compute it before killing them); Sentinel needs the primary-down window < 10 x down-after to promote; the load generator's own event-loop lag must be checked before trusting a latency (same-100 was generator-bound).
Open: F1 (clients stay behind after a Redis outage until resync - needs client anti-entropy/gap detection plus a regression test), longer soak (> 30 min), multi-host, real browsers under load, production rate limits under load.
Invariant added: list endpoints must not flush rooms of documents the caller cannot see (`collab.flushFor`).

## Phase 5C pointer
Read `PHASE5C_VERIFICATION.md`. New tests: backend `test/pdfExport.test.js` (needs poppler-utils), `test/integration/{ownershipTransfer,relayRecovery,googleAuth,commentAnchors}.test.js`, frontend collab.test.js (+5). Set `MONGOD_BIN` or integration tests SKIP (`pass 0` is not a pass).
Invariants added: sessions are `tokenVersion`-checked on every REST call and socket handshake; ownership changes only through the atomic transfer route (legacy `PATCH /share/:id role=owner` is NOT atomic and was left unchanged); comment positions and relocation use Yjs index space (embeds = 1); a client must never auto-resend after forbidden/stale.
Open: real Google credentials E2E, browser E2E of the new flows, UI for ownership transfer, tables (the editor has none), load impact of the per-request session lookup.

## Phase 5D pointer (final milestone of the original five-phase roadmap) - COMPLETE as a verified checkpoint, NOT production-ready
Read `RELEASE_SUMMARY.md` first, then `PHASE5D_VERIFICATION.md` (evidence, limits), `RUNBOOKS.md` sections 7-10 (backup/restore, Redis, cold start, production config).
* Changed in 5D: PDF renderer (`puppeteer-core`, 3 isolation layers), `utils/clientAddress.js` + socket sync bucket, `services/ownership.js` (atomic, shared by the legacy PATCH), authorise-before-flush, `config/production.js`, Google nonce (`models/AuthNonce.js`, `POST /auth/nonce`, `GOOGLE_NONCE`), dependency upgrades/removals, Dockerfile (Chromium), CI, new tests and load tools.
* Invariants to keep: B2 fencing/persistence untouched; every security fix has a test that was RED on the 5C code; never count a SKIPPED run as a pass (no `MONGOD_BIN` => suites skip); `GOOGLE_NONCE` stays `optional` until real Google sign-in is verified in staging.
* **Never verified (carry forward):** real Google sign-in/OAuth provider flow; nonce behaviour against real Google; Docker image builds / `docker compose up` / GitHub Actions (Docker Hub blocked here); multi-host network partitions; TLS; production topology (Compose is single-node); performance beyond the tested workload (25-50 simulated editors, one host).
* **Known open items:** share add/remove/role-change keep a loaded-document owner check (low); no transfer-ownership UI; token in `localStorage` (CLOSED in Phase 6: memory-only access token + HttpOnly refresh cookie); per-instance in-memory rate limits; no cap on total document history; remaining npm advisories (see audit); the OS-level PDF network isolation is unavailable in the cap-dropped container.
* Suggested next work (beyond the original roadmap; do not start without a request): see `PHASE5D_VERIFICATION.md` section 8.

## Phase 6 handoff
Start with PHASE6_RESUME.md. New env vars: ACCESS_TOKEN_SECONDS, SESSION_IDLE_DAYS, SESSION_ABSOLUTE_DAYS, COOKIE_SAMESITE, COOKIE_SECURE, TLS_TERMINATED, LEGACY_TOKENS, REFRESH_GRACE_MS, RATE_LIMIT_REFRESH, REDIS_SENTINEL_PASSWORD, PDF_RENDERER_TOKEN, GOOGLE_NONCE. HA: `docker-compose.ha.yml` (generate `deploy/ha/mongo-keyfile` first; it is secret and git-ignored). Invariants (durable ack, fencing, restore epoch, session revocation) are unchanged.

Phase 6 status of record: `PHASE6_RESUME.md` (consolidated; read it first). Latest verified checkpoint: WIP-4.
Shipped-image verification is BLOCKED in the sandbox (registry access); see the table at the end of PHASE6_RESUME.md for the exact verified / partial / untested / blocked split.

External verification package (not yet executed): docs/phase6-external-verification/README.md. Shipped-image, real-TLS, real-Google, partition and CVE results do not exist yet; Phase 6 application-level and substitute-image testing is substantially complete but shipped-image verification is blocked by registry access. NOT production-ready.

## Phase 6 external host handoff (2026-11-14)
Shipped-image deployment verification remains BLOCKED/UNTESTED (no registry access here; nothing run). Use `EXTERNAL_HOST_HANDOFF.md` with WIP-4 (SHA-256 131f50dbb72722069a495c198f00d5de34f2974d3fbe92a27d3bdc25059d4a9e) + `phase6-external-verification-v2.zip` (SHA-256 0506296a0252f8cdc28387fa3280403031062d1b461b8d308574c8690562bce2) on a dedicated Docker host; step 3 runs `docker compose down -v` for project `ode`. Not production-ready until every gate in the returned report is VERIFIED.

## Package v3 (2026-11-14 20:30 IST)
Use `phase6-external-verification-v3.zip` SHA-256 `dc1de6a18b300acfffd0481bde3c9dde6e78127010cff2a0df1a77a7ded36a3c` (v2 `0506296a…bce2` superseded) with WIP-4 `131f50db…4a9e`; paths in PHASE6_RESUME.md. Still BLOCKED / NOT PRODUCTION READY.

## Package v4 (post-audit, 2026-11-14)
Current: `phase6-external-verification-v4.zip` SHA-256 `4c054ab91e3b40edf49783d7cc032f42921e666453fb0659bfa5d73796b39430` with WIP-4 `131f50db…4a9e`. v3 `dc1de6a1…6a3c` and earlier are superseded. Still BLOCKED / NOT PRODUCTION READY. Details: PHASE6_RESUME.md.

## Package v5 — FROZEN (2026-11-14)
Use only `phase6-external-verification-v5.zip` SHA-256 `3810c7133f704b2d9d56046f4f70f0d2612e40f5a485206d8fd6d2cbac25272c` with WIP-4 `131f50db…4a9e`. v4 and earlier are superseded (v4 leaked the renderer token into evidence). BLOCKED / NOT PRODUCTION READY. See PHASE6_RESUME.md.
