# Phase 4 verification - multi-instance scaling and production readiness

Phase 4 removes the single-backend-instance limit, adds role management to the sharing dialog, makes revision numbers unique,
anchors comments to Yjs relative positions, and adds operational endpoints. Checkpoint B (`online-document-editor-phase4-checkpoint-b.zip`) was an intermediate milestone; this is the final Phase 4 state.

## 1. Multi-instance architecture
```
 browsers --LB--> backend 1 --\                  /-- MongoDB  (all durable state: documents, CollabUpdate log, versions, comments)
                  backend 2 ---+-- Redis --------+
                  backend N --/   (socket.io adapter pub/sub + per-document lease lock)
```
- **State lives in MongoDB.** Each instance keeps a cache of in-memory Yjs rooms; every locked operation first re-reads `Document.restoreCount` (the epoch) and applies log rows it has not seen (`seq > room.seq`), so caches converge.
- **Redis adapter** (`@socket.io/redis-adapter`): room broadcasts (`yjs-update`, presence, `document-restored`, ...) reach sockets on every instance. Cluster-wide actions (re-check permissions after a share change, close a deleted document) use `io.serverSideEmitWithAck`, so the HTTP request that caused them returns only after every instance acted on ITS sockets (or the ack timeout elapsed; the periodic sweep and per-update authorization re-check cover that case).
- **Distributed lock** (`services/coordination.js`): per document, `SET ode:lock:<id> <token> NX PX LOCK_TTL_MS`, renewed every TTL/3 while the operation runs, released with a compare-and-delete Lua script. An in-process queue sits in front so one instance does not hammer Redis. Held around: applying/syncing updates, materialising, compaction, checkpoint, restore, release, delete.
- **Fail closed.** The lock client has no offline queue: with Redis unreachable `acquire` throws, the operation errors, nothing is acknowledged. There is no fallback to "process-local" locking when `REDIS_URL` is set.
- **Process safety.** The adapter publishes without catching errors; unhandled rejections during a Redis outage used to terminate the backend (found by the outage test). Publishes now go through a wrapper that counts and logs failures (`redis_publish_failures_total`). Missed broadcasts are recovered by the clients' `yjs-sync`.

## 2. Fencing sequence behaviour
A lease is not proof of exclusivity: a process paused (GC, SIGSTOP, VM stall) can outlive its lease. Therefore correctness does not depend on the lock alone.
- Every `CollabUpdate` row has `seq`, allocated by the lock holder as `last seq + 1`. A partial UNIQUE index on `{documentId, epoch, seq}` (rows from Phase 3 have no `seq`) lets exactly one writer store a given position.
- A paused ex-holder that wakes up and writes with its old position gets E11000. It discards its room, counts `collab_fence_conflicts_total`, and answers `code:"persist"`: **not acknowledged and not retried by the server** (it no longer owns the lock). The client keeps the change unacknowledged and re-sends it with `sync()` under a fresh lock. A lease the process knows it lost (`lost` flag from the renewal timer) is refused before writing.
- Compaction takes a NEW position (`seq+1`) for the merged row, so other instances re-read it once (idempotent) and a stale writer cannot overwrite it.
- Epoch correctness: restore bumps `restoreCount` under the lock; every other instance notices on its next locked call, discards its old-epoch room, and clients with an old epoch get `code:"stale"`.
- **Test** (real processes): instance 0 `SIGSTOP`s itself inside the locked region right before persisting; instance 1 waits out the lease, takes the lock and writes the same position; instance 0 is `SIGCONT`ed: its write is rejected with `persist`, the fenced bytes are not in MongoDB, the metric increments, and after the client re-syncs both edits exist everywhere.

## 3. Requirements
- MongoDB >= 6 (tested 7.0.34), reachable by every instance. Redis >= 6 (tested 7.0.15), reachable by every instance; one Redis is a single point of failure for WRITES (reads of already-materialised content still work); use a managed/HA Redis in production.
- Every instance: same `MONGO_URI`, `REDIS_URL`, `JWT_SECRET`, `CLIENT_ORIGIN`. A load balancer that supports WebSockets; sticky sessions are NOT required for correctness (clients re-sync), but socket.io long-polling fallback needs stickiness, so keep `transports: websocket` or enable stickiness.
- Environment: `LOCK_TTL_MS` (15000), `LOCK_WAIT_MS` (10000), `CLUSTER_ACK_TIMEOUT_MS` (5000), `SHUTDOWN_TIMEOUT_MS` (15000), `METRICS_TOKEN` (optional), plus all Phase 3 variables.

## 4. Health, readiness, metrics, graceful shutdown
| Endpoint | Behaviour |
|---|---|
| `GET /health` | `{ok:true, uptimeSec}`. Liveness only: touches no dependency, returns 200 while the process runs. |
| `GET /ready` | 200 `{ready:true, mongo:"up", redis:"up"\|"not-configured"}` only when MongoDB answers a ping, Redis answers a ping (if configured) and shutdown has not begun; otherwise 503 with the failing part (`down`). A throwing check yields non-200, never "ready". |
| `GET /metrics` | JSON `{counters, gauges, histograms}`; `?format=prometheus` or `Accept: text/plain` for Prometheus text. `METRICS_TOKEN` makes it require `Authorization: Bearer`. Contains counts only (no ids, emails, content, hostnames or connection strings). |

Metrics include: `http_requests_total`, `http_5xx_total`, `http_rate_limited_total`, `http_request_ms`, `socket_connections` (gauge) / `_total`, `collab_sessions`, `collab_active_rooms`, `collab_updates_applied_total`, `_duplicate_`, `_stale_`, `_invalid_`, `collab_persist_failures_total`, `collab_fence_conflicts_total`, `collab_compactions_total`, `collab_catchup_rows_total`, `collab_epoch_changes_total`, `auth_failures_total`, `authz_denied_total`, `access_revoked_total`, `socket_rate_limited_total`, `lock_wait_ms`, `lock_contended_total`, `lock_lost_total`, `redis_up`, `redis_publish_failures_total`, `cluster_ack_timeouts_total`, `version_unique_index`, process uptime/RSS.

Graceful shutdown (SIGTERM/SIGINT): `/ready` -> 503 immediately; stop accepting; disconnect sockets (clients reconnect elsewhere and re-sync); materialise every in-memory room to MongoDB; close Redis and MongoDB; exit 0. A hard timeout (`SHUTDOWN_TIMEOUT_MS`) exits 1. Startup: MongoDB unreachable -> exit non-zero; Redis unreachable -> the process never listens (so it is never ready).

## 5. Role management workflow
Sharing dialog (owner only): each collaborator row has a selector Can edit / Can comment / Can view / Make owner. A change calls `PATCH /documents/:id/share/:userId {role}`; the row shows a busy state, a status message ("Grace can now view") or an error alert (and the list is reloaded to show the real role). "Make owner" shows a confirmation first and calls the same endpoint with `role:"owner"`: ownership moves to an existing collaborator, the previous owner becomes an editor, the dialog then explains that only the new owner manages sharing. Server rules: owner only (403 otherwise), the owner's own role cannot be changed (400), unknown member 404, unknown role 400. After every change `io.revalidateDocument` runs on every instance, so an open editor switches to read-only (or back) immediately, and removed members are evicted; every update is also re-authorised against MongoDB.

## 6. Revision-number index and migration
`Version` has a UNIQUE index `{documentId, versionNumber}` (replacing the non-unique `-1` index). New revisions already used an atomic `$inc` counter; the index makes a duplicate impossible rather than merely unlikely. Databases written by Phase 1 code may contain duplicates (old non-atomic counter), which stop the index from building.

`backend/scripts/migrate-version-index.js` (needs `MONGO_URI`):
1. **Inspect** - `node scripts/migrate-version-index.js` reports: duplicate (document, number) groups, invalid/non-integer numbers, document counters lagging behind their highest revision, orphan revision sets, `restoredFrom` rows pointing at a duplicated number, and whether the unique index exists. Exit 0 = clean, 2 = problems. Changes nothing.
2. **Apply** - `--apply` creates the unique index and raises lagging `Document.version` counters (counters only ever increase). It REFUSES (exit 2, nothing changed) while duplicates or invalid numbers exist.
3. **Renumber** - `--apply --renumber` is for databases where step 1 reported duplicates and you accept that the LATER copy of each duplicate gets a new number above the document's maximum. The earliest keeps its number; nothing is deleted; content is never touched; the old number stays on the row (`originalVersionNumber`) and in the `versionmigrationlog` collection. Rows whose `restoredFrom` pointed at an ambiguous number are listed in the report so a human can judge them.
4. **Rollback** - `--rollback` restores every renumbered row from `versionmigrationlog` and drops the unique index (history returns exactly as it was, duplicates included). Dropping the index manually: `db.versions.dropIndex("documentId_1_versionNumber_1")`.
5. **Before production**: take a `mongodump` (or snapshot), run step 1 against a RESTORED COPY, review, then run on production in a maintenance window. The script is re-runnable: after success a second run is a no-op. The application also logs `version.unique_index_missing` and exposes `version_unique_index=0` while the index is absent.
Why before deploying: without it the new index cannot be built on a Phase 1 database, and uniqueness would silently not be enforced.
Tested on a real mongod: report mode, refusal, renumber without deleting history, counter repair, rerun no-op, rollback, clean database.

## 7. Comment anchor design
A comment stores `anchor {start,end,epoch}` = Yjs RELATIVE positions (base64) taken from the author's own `Y.Doc` (start sticks to the first selected character, end to the last), plus `quote` (the selected text, <= 400 chars) and the legacy `position` for old clients. Relative positions name characters, so they follow concurrent inserts/deletes on every client; text typed inside the selection extends it, text typed exactly at either edge is outside it. Resolution: browsers re-resolve against their live document (`lib/commentAnchor.js`); `GET /comments/:documentId` resolves on the server and returns the live `position` and `orphaned`. Fallbacks: deleted selection -> `orphaned:true`, `position:null`, comment text/quote/replies kept and shown in the panel; after a restore (new epoch) the quote is searched near the old position and the comment is re-anchored, otherwise orphaned; legacy comments (no anchor) are anchored lazily from their stored range at first read (drift before that first read cannot be recovered). Malformed anchors are rejected (400), anchors from an old epoch are rejected (409).

## 8. Two-instance test setup
`backend/test/helpers/cluster.js` starts a real `mongod` (temp dir, random port), a real `redis-server` (random port), and N real backend processes (`node src/server.js`) with a shared `MONGO_URI`/`REDIS_URL`; the tests drive them with real `socket.io-client` sockets and HTTP. Nothing is mocked. `qa/browser-smoke-cluster.js` additionally builds the SPA twice (API base differs) and drives two Chromium browsers, one per backend instance. Needs `MONGOD_BIN` (or `MONGO_TEST_URI`, except for the outage tests) and `redis-server` (`REDIS_BIN` or PATH).

## 9. Commands and results
All results below are from a CLEAN STAGED COPY (see section 10) unless marked otherwise.
| Suite | Command (from `backend/` unless noted) | Result |
|---|---|---|
| Backend unit/route/socket (in-memory models) | `npm test` | 99/99 pass |
| Real MongoDB + revision index/migration | `MONGOD_BIN=<mongod> node --test test/integration/mongo.test.js test/integration/versionIndex.test.js` | 29/29 pass, 0 skipped |
| Two-instance cluster (real mongod, redis-server, 2 backends) | `MONGOD_BIN=<mongod> node --test test/integration/cluster.test.js` | 18/18 pass, 0 skipped |
| Real-dependency observability (outages, SIGTERM, startup failures) | `MONGOD_BIN=<mongod> node --test test/integration/observability.test.js` | 8/8 pass, 0 skipped |
| Frontend (`frontend/`) | `CI=true npx react-scripts test --watchAll=false` | 5 suites, 42/42 pass |
| Production build (`frontend/`) | `CI=true npm run build` | Compiled successfully |
| Original browser smoke (fresh in-memory harness) | `node test/e2e-server.js` then `node qa/browser-smoke.js` (root) | 32 pass, 0 fail |
| Phase 2 browser smoke (fresh harness) | `node qa/browser-smoke-phase2.js` | 51 pass, 0 fail |
| Two-backend browser smoke (real mongod + redis, 2 backends, 2 SPAs) | `NODE_PATH=$(npm root -g) MONGOD_BIN=<mongod> FORCE_BUILD=1 node qa/browser-smoke-cluster.js` | 31 pass, 0 fail |

Environment: mongod 7.0.34, redis-server 7.0.15, Node as installed in the sandbox, all on one machine (127.0.0.1).

## 10. Which directory each run used
- **Working tree** `/home/claude/p4/work`: full regression after the last code change: backend 99/99, MongoDB + index/migration 29/29, cluster 18/18, real-dependency observability 8/8, frontend 42/42, build ok, smokes 32/32, 51/51, cluster smoke 31/31.
- **Clean staged copy** (`/home/claude/p4/stage`, `npm ci` from the lockfiles, same commands): identical numbers - backend 99/99, MongoDB + index 29/29, cluster 18/18, observability 8/8, frontend 42/42, build ok, smokes 32/32, 51/51, cluster smoke 31/31 (`/tmp/regress.sh /home/claude/p4/stage`, after `npm ci` in backend and frontend).
- **Extracted final ZIP**: unzipped into a separate directory and `diff -r` against the staged tree (identical except files named below). The test suites were NOT re-run from the extracted ZIP.

## 11. Known limitations and deployment warnings
- Redis is a single point of failure for collaboration writes (they fail closed). Plan for an HA Redis; recovery is automatic (the outage test restarts Redis and verifies relay and `/ready` recover).
- A pause longer than `LOCK_TTL_MS` is survivable only because of the sequence fence; widening the TTL reduces lock churn, narrowing it speeds failover.
- Rolling upgrade from Phase 3: Phase 3 instances write rows without `seq` and do not take the Redis lock. Stop (drain) all Phase 3 instances before starting Phase 4 ones; do not run both against one database.
- Without `REDIS_URL` exactly one instance is supported.
- Comment anchors: legacy comments freeze at first read; a restore relocates by quoted text only (a quote that occurs several times resolves to the nearest to the old position); anchors are not tracked inside table/embedded blocks specially.
- Ownership transfer has no undo and no "pending acceptance" step.
- Not tested: real multi-host networking/latency, Redis Cluster/Sentinel, MongoDB replica sets/transactions, MongoDB versions other than 7.0.34, Redis other than 7.0.15, more than two instances, load/soak behaviour, PDF export, Google sign-in, Docker image, Windows/macOS.
- The browser smokes run Chromium headless without Google's script (blocked in the sandbox).
- The `version_unique_index` check only warns; it does not stop a server from starting on an unmigrated database.
