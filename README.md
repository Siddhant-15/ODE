# Docs - collaborative document editor

React 18 + Quill 2 front end, Express 5 + Mongoose + socket.io back end, MongoDB (+ Redis for more than one backend instance), Google Sign-In.
Dark macOS-inspired UI, live collaboration (Yjs over socket.io), autosave, sharing with roles,
comments, find & replace, outline, version history (checkpoints, comparison, restore), local draft recovery, starred/duplicated documents, and PDF/Word/Markdown export. **No AI features.**

## Setup

Prerequisites: Node 18+, a MongoDB instance, a Google OAuth *Web* client ID
(authorised JavaScript origin = the URL you serve the frontend from).

```bash
cp backend/.env.example backend/.env      # set MONGO_URI, JWT_SECRET, GOOGLE_CLIENT_ID, CLIENT_ORIGIN
cp frontend/.env.example frontend/.env    # set REACT_APP_GOOGLE_CLIENT_ID and API/socket URL

# backend (puppeteer-core is an optional dependency since Phase 6 and needs no download; it is only used when PDF_RENDERER_URL is unset;
# PDF export then needs a Chromium available to puppeteer)
cd backend && npm install && npm start     # http://localhost:3000

# frontend (another terminal; CRA dev server defaults to port 3000, so pick another)
cd frontend && npm install && PORT=3001 npm start
```

## Tests

```bash
cd backend  && npm test                                   # node:test, no database needed (in-memory stand-in models; NOT a MongoDB integration test)
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/mongo.test.js   # REAL MongoDB (spawns a private mongod on a random port + temp dir)
cd backend  && MONGO_TEST_URI=mongodb://127.0.0.1:27017/ode_test node --test test/integration/mongo.test.js   # ...or an existing server (uses a throw-away database)
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/versionIndex.test.js    # revision-number index + migration (real MongoDB)
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/cluster.test.js         # TWO real backend processes + real mongod + real redis-server (REDIS_BIN or PATH)
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/observability.test.js   # health/ready/metrics, dependency outages, graceful shutdown (real processes)
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/coordination.test.js    # lock lifecycle and shutdown against a real redis-server
cd backend  && MONGOD_BIN=/path/to/mongod node --test test/integration/replset.test.js         # 3-member MongoDB replica set: stepdown, SIGKILL of the primary, majority loss, durability (about 4 minutes)
# without MONGOD_BIN / MONGO_TEST_URI (and redis-server for the cluster suites) the integration suites are skipped visibly
cd frontend && CI=true npx react-scripts test --watchAll=false
cd frontend && CI=true npm run build                      # production build (lint warnings fail in CI mode)
```

Browser smoke harness (no MongoDB / Google needed): build the frontend, then
`cd backend && node test/e2e-server.js` serves the real app on :3001 and API on :3000 with seeded users;
`backend/test/.e2e-session.json` holds ready-made tokens (see `PHASE_1_VERIFICATION.md`).
Then `node qa/browser-smoke.js` (Phase 1 checks + live collaboration), restart the harness for a fresh state and run `node qa/browser-smoke-phase2.js` (needs `playwright`).
The harness also opens a test-only control port :3002 (`/block?user=<id>`, `/unblock?user=<id>`, `/restart`) used to simulate a lost connection and a backend restart.

## Real-time collaboration (Phase 3)

Text is a shared [Yjs](https://yjs.dev) `Y.Text` bound to Quill. The server keeps one in-memory `Y.Doc` per active document, rebuilt from an
append-only `CollabUpdate` log in MongoDB; every accepted update is stored before it is acknowledged or relayed, so concurrent and offline edits
merge instead of overwriting each other and survive a backend restart. `Document.content` is a materialised view used by the dashboard, export and
version history. Details: `PHASE_3_VERIFICATION.md`.

Optional environment variables (defaults in brackets): `COLLAB_MATERIALIZE_MS` [1000], `COLLAB_COMPACT_EVERY` [100], `VERSION_MIN_INTERVAL_MS` [300000],
`RATE_LIMIT_*` (HTTP limits), `SOCKET_CONNECT_BURST/PER_SEC`, `SOCKET_UPDATE_BURST/PER_SEC`, `SOCKET_REVALIDATE_MS` [30000], `TRUST_PROXY`, `LOG_LEVEL` (`silent` disables logs).

## Running more than one backend instance (Phase 4)

Set `REDIS_URL=redis://host:6379` on EVERY instance (same Redis, same MongoDB) and put them behind a load balancer. Redis provides the
socket.io adapter (cross-instance rooms/broadcasts) and a per-document distributed lock; MongoDB holds all state, and a unique
log-position index fences out any process whose lock lapsed. **Without `REDIS_URL` run exactly one instance** (a warning is logged).
If Redis is unreachable, collaboration writes fail closed (clients keep their edits and re-send); the instance never falls back to an unlocked mode.

Operational endpoints (no secrets, no document content): `GET /health` (liveness), `GET /ready` (200 only when MongoDB is reachable,
Redis is reachable when configured, and the process is not shutting down; otherwise 503), `GET /metrics` (JSON, or `?format=prometheus`;
set `METRICS_TOKEN` to require `Authorization: Bearer <token>`). On SIGTERM/SIGINT an instance reports not-ready, disconnects its sockets
(clients reconnect to another instance), materialises in-memory edits to MongoDB, closes Redis/MongoDB and exits 0 (hard limit `SHUTDOWN_TIMEOUT_MS`, default 15000).
Other settings: `LOCK_TTL_MS` (15000), `LOCK_WAIT_MS` (10000), `CLUSTER_ACK_TIMEOUT_MS` (5000).

### Required migration before deploying Phase 4 to an existing database

Revision numbers are now unique per document. A database written by Phase 1 code may contain duplicates, which would prevent the unique index from being built.
Back up first (`mongodump`), then from `backend/` with `MONGO_URI` set:

```bash
node scripts/migrate-version-index.js                       # 1. inspect: report only, changes nothing (exit 2 = problems found)
node scripts/migrate-version-index.js --apply               # 2. create the unique index (refuses while duplicates exist)
node scripts/migrate-version-index.js --apply --renumber    # 3. ONLY if duplicates were reported and you accept renumbering the later copy
node scripts/migrate-version-index.js --rollback            # undo renumbering from the log and drop the unique index
```
Details, safety properties and rollback notes: `PHASE_4_VERIFICATION.md`. Also drain/stop Phase 3 instances before starting Phase 4 ones (see limitations there).

## MongoDB replica sets and durability (Phase 5B)
Use a replica set in production (`MONGO_URI=mongodb://h1,h2,h3/db?replicaSet=rs0`). The backend asks for **`w:"majority"`, journaled writes and `readConcern: "majority"` explicitly**, so "saved" means the update survives the loss of the primary and does not depend on the cluster's default write concern (which an operator can weaken). Retryable writes (driver default) ride out a stepdown; an update sent while there is no primary waits for the election (observed ~11 s with the default 10 s election timeout) and is then stored, or is refused with `code:"persist"` and re-sent by the client. Without a majority nothing is acknowledged and `/ready` reports 503 until the set recovers (the backend recovers without a restart).
Env: `MONGO_WRITE_CONCERN` (default `majority`; any other value is a deliberate weakening and logs a warning), `MONGO_WTIMEOUT_MS` (default none), `MONGO_SERVER_SELECTION_MS` (default driver 30000). A standalone `mongod` still works (majority of one) but has no failover.

## Docker and Docker Compose (Phase 5A)
```
cp .env.example .env                      # set MONGO_ROOT_PASSWORD, MONGO_APP_PASSWORD, REDIS_PASSWORD, JWT_SECRET (openssl rand -hex 24 / 48), GOOGLE_CLIENT_ID
docker compose up -d --build --wait
open http://localhost:8080                # web   (API/Socket.io on http://localhost:8081)
docker compose logs -f backend1 backend2
docker compose stop backend1              # graceful removal: sockets drop, rooms flushed to MongoDB, leases released, exit 0
docker compose down                       # keeps the mongo-data / redis-data volumes; add -v to delete the data
```
Services: `lb` (nginx, the only published ports: 8080 web, 8081 api) -> `frontend` (static SPA) and `backend1`/`backend2` -> `mongo` (auth on, least-privilege app user, volume `mongo-data`) and `redis` (password, AOF, volume `redis-data`). Start order is enforced by health checks (`service_healthy`). `/metrics` is not routed by the lb (scrape backends on the internal network). Secrets come only from `.env` (git-ignored) - the compose file refuses to start without them. The public API origin is compiled into the frontend image (`PUBLIC_API_ORIGIN`), so changing it needs `docker compose build frontend`.

**Status in this release:** the images and the compose stack were written but could NOT be built or run in the development sandbox (Docker Hub is blocked by its egress policy). The same topology was verified as plain processes (`qa/process-stack.js`). Run `docker compose up --build` and `qa/stack-smoke.js` (see `PHASE_5A_VERIFICATION.md`) on a machine with registry access before relying on the images.

## Access model (enforced on the server)

| Role | Read | Edit text / save | Comment | Share, rename, delete |
|---|---|---|---|---|
| owner | yes | yes | yes | yes |
| editor | yes | yes | yes | no |
| commenter | yes | no | yes | no |
| viewer | yes | no | no | no |

Version history: every member can list/preview/compare revisions; only owner/editor can save checkpoints or restore.

REST routes use a JWT; socket.io connections must present the JWT in the handshake and are checked per document.

## Release status, security and operations (Phase 5D)
This is the final checkpoint of the original roadmap. It is **verified on one host with simulated load; it is not claimed production-ready** (see `RELEASE_SUMMARY.md` and `PHASE5D_VERIFICATION.md`: Docker/Compose never executed here, real Google sign-in never tested, no TLS, no multi-host test).
* Production env: `NODE_ENV=production` refuses to start with a weak `JWT_SECRET` or missing/`*` `CLIENT_ORIGIN`; set `TRUST_PROXY` to the number of proxy hops; `GOOGLE_CLIENT_ID`; `GOOGLE_NONCE=optional|required|off` (replay protection, see RUNBOOKS 10); PDF export needs Chromium (`PUPPETEER_EXECUTABLE_PATH`, `PDF_NETNS`).
* Backup/restore and cold-start procedures (tested): `RUNBOOKS.md` sections 7-9.
* Tests: `cd backend && npm test` (unit, needs poppler + Chrome for PDF) and `npm run test:integration` (needs `MONGOD_BIN`, `redis-server`, MongoDB tools; suites SKIP without them, which is not a pass); frontend `CI=true npx react-scripts test --watchAll=false`; browser E2E `node qa/browser-smoke-5c.js`.

## Project docs

`PROJECT_AUDIT.md` (baseline audit), `HANDOFF.md` (state + next steps), `CHANGELOG.md`, `PHASE_1_VERIFICATION.md`, `PHASE_2_VERIFICATION.md`, later phases' `*_VERIFICATION.md`, `RUNBOOKS.md`, `RELEASE_SUMMARY.md`.

## Phase 6: production hardening
Sessions use a 15-min in-memory access token plus an HttpOnly refresh cookie (CSRF header required). PDF export runs in an isolated renderer container. An HA overlay (3 Mongo, Redis+2 replicas+3 Sentinels) is in `docker-compose.ha.yml`; see RUNBOOKS.md. Status and limits: PHASE6_RESUME.md.

HA verification scripts: `qa/ha-failover.js`, `qa/ha-resilience.js` (substitute images only so far).
