# Phase 5A verification - Docker, Compose and CI

Baseline: `online-document-editor-phase4.zip` (SHA-256 `43b6fdd1dbf88a475633a34286f4ee5703b7aeeaffaccf4725dd7608fdcfd256`, verified before extraction) extracted to `/home/claude/p5/work`.

## 0. Result in one table
| Area | Status |
|---|---|
| Dockerfiles, Compose file, nginx configs, CI workflow written | DONE |
| `docker compose config` (variable interpolation / schema) | PASSED (with `.env.example` values) |
| Docker image builds | **BLOCKED** - `registry-1.docker.io` is denied by the sandbox egress policy (HTTP 403 on CONNECT); no local base images exist. Not circumvented. |
| `docker compose up`, container health checks, container signal handling | **BLOCKED** (same reason). **Not run. Not verified.** |
| Same topology as local processes (auth'd mongod, auth'd redis, 2 backends, real nginx LB + SPA server) | PASSED - `qa/process-stack.js`, 24/24 (section 4). Substitute, NOT a container test. |
| CI workflow | YAML parses; every command it runs was executed locally (sections 3-4). **The workflow itself was never executed by GitHub Actions.** |
| Full Phase 4 regression after the 5A changes | PASSED (section 5) |

## 1. What was added
- `backend/Dockerfile` (node:22-alpine, multi-stage `npm ci --omit=dev`, pandoc, tini as PID 1, non-root `node` user, `HEALTHCHECK` on `/health`, `STOPSIGNAL SIGTERM`), `backend/.dockerignore`.
- `frontend/Dockerfile` (build stage with `REACT_APP_*` build args, nginx 1.27 serving the build), `frontend/nginx.conf` (SPA fallback, immutable asset caching, `index.html` no-cache, security headers, `/healthz`), `frontend/.dockerignore`.
- `docker-compose.yml` (replaces the old two-service file): `mongo` (auth on, `deploy/mongo-init.js` creates a least-privilege `readWrite` app user, volume `mongo-data`), `redis` (`--requirepass`, AOF, volume `redis-data`), `backend1`/`backend2` (same image), `frontend`, `lb`. Health checks on every service and `depends_on: condition: service_healthy`; `stop_grace_period: 20s` (> `SHUTDOWN_TIMEOUT_MS`); `cap_drop: ALL`, `no-new-privileges`; only the lb publishes ports (8080 web, 8081 api); Mongo and Redis are internal. Secrets are required interpolations (`${VAR:?}`): the stack will not start without a `.env`.
- `deploy/nginx-lb.conf` (round-robin upstream, websocket upgrade, `/metrics` answered 404, passive failover with `proxy_next_upstream` for idempotent requests only), `deploy/mongo-init.js`, `deploy/docker-compose.smoke.yml` (publishes Mongo on loopback for the smoke seeding), root `.env.example`, root `.dockerignore`.
- `.github/workflows/ci.yml`: jobs `backend`, `integration` (installs redis-server and mongod 7.0.14, runs `npm run test:integration`, **fails if any test was skipped**), `frontend` (tests + production build; CRA runs ESLint during the build and `CI=true` makes warnings errors - this is the project's only lint step), `images` (builds the compose stack with a throw-away generated `.env`, runs `qa/stack-smoke.js`, gracefully stops backend1, asserts exit code 0 and no leaked lease). No secrets in the workflow.
- `qa/stack-smoke.js` (24 checks against a running stack through the load balancer), `qa/process-stack.js` (starts the process-level stack and runs the smoke).
- README "Docker and Docker Compose" section.

## 2. Defects found by the new stack smoke, and fixed
1. **Graceful instance removal stranded a document lease (backend, Phase 4 defect).** `io.disconnectSockets()` starts session-end work (`release()`: snapshot/compaction) that holds the document's Redis lease; the shutdown then closed Redis underneath it, so the lease stayed until `LOCK_TTL_MS` (15 s). Every other instance then timed out (`LOCK_WAIT_MS` 10 s) on `yjs-sync` for that document. Observed: sync on the surviving instance failed after 10 068 ms; a lock with ~4 s TTL remained in Redis after the process had exited 0. Fix (`services/coordination.js`, `server.js`): shutdown drains in-flight locked operations first (`drain()`, `SHUTDOWN_DRAIN_MS`, default 5 s), then releases any lease still held with the compare-and-delete script (only our own token), and afterwards `withLock` refuses to run (fail closed) instead of silently running without the Redis lock. After the fix the same sync takes ~9 ms and Redis holds no lock. Regression tests: `test/integration/coordination.test.js` (real redis-server; 4 subtests + parent; 4 of 5 fail on the old code) and a no-leaked-lease assertion in the SIGTERM test of `test/integration/observability.test.js`. A second end-to-end test (`removing an instance ... strands no lease`) passes but does NOT reproduce the old failure on a fast local mongod (timing dependent); the deterministic proof is the coordination test and the process-stack smoke.
2. **Clicking a comment could select slightly stale text (frontend, Phase 4 defect, intermittent).** `focusComment` used positions memoised up to 250 ms after the last edit, so a click right after a remote edit selected e.g. `"st paragr"` instead of `paragraph`. It made the two-backend browser smoke fail intermittently: 3 failures in 9 runs (2 of them on unmodified Phase 4 source, so it is not caused by 5A). Fix: resolve the anchor against the live Y.Doc at click time (`TextEditor.js`). After the fix: 6 of 6 consecutive runs 31/31, and 31/31 in the staged-copy regression.
3. Test-harness mistakes of my own, corrected: the smoke compared document text without Quill's seed newline; the harness passed `cwd` as an environment variable; stale nginx workers kept ports after a SIGKILLed master (cleanup now sends SIGQUIT first).

## 3. Static / config checks that ran
- `docker compose --env-file .env.example config`: valid.
- `nginx -t` on both generated configs (the repository files with only hostnames and ports substituted): ok (nginx 1.31.8 from conda-forge).
- `.github/workflows/ci.yml`: parsed with a YAML loader. Paths (`backend/`, `frontend/`, `qa/`, `deploy/`), commands and lockfile installs (`npm ci`) match what was run locally.
- Not run: hadolint or any Dockerfile linter (not installed), `actionlint`.

## 4. Process-level stack (substitute for containers)
`node qa/process-stack.js` with `MONGOD_BIN=/home/claude/tools/mongo/bin/mongod NGINX_BIN=/home/claude/tools/nginx/bin/nginx FRONTEND_BUILD=<production SPA build made for API http://127.0.0.1:18081>`.
Processes: mongod 7.0.34 `--auth` (root + app user `readWrite`, exactly as `deploy/mongo-init.js` creates), redis-server 7.0.15 `--requirepass --appendonly yes`, two `node src/server.js` with the compose environment (`NODE_ENV=production`, `TRUST_PROXY=1`, authenticated `MONGO_URI`/`REDIS_URL`, `CLIENT_ORIGIN`), nginx (SPA server from `frontend/nginx.conf`) and nginx (LB from `deploy/nginx-lb.conf`), all on loopback.
Result: **24 smoke checks + 5 harness checks pass** - SPA and client route served, SPA baked with the API origin, `/lb-health`, `/health`, `/ready` (mongo up, redis up) through the lb, `/metrics` not exposed (404), 401 without a token, no connection strings/secrets in responses, document create/share through the lb, stranger denied, sockets balanced across both backends (A on instance 1, B on instance 2), join as owner/editor, edit acknowledged only after persistence, B receives A's edit and A receives B's edit across instances and converge, updates persisted in MongoDB, owner removes B -> B's socket on the other instance receives `access-revoked`, backend 1 stopped with SIGTERM in 11 ms -> its socket disconnected, lb still `/ready` with one instance, a reconnecting client sees all earlier text and edits are acknowledged, backend 1 exit code 0, backend 2 still running, no lease left in Redis, no password/JWT secret in any process output, backend 1 logged its shutdown.
Not covered by this substitute: images, Dockerfile correctness, compose health checks and start ordering, container networking/DNS, volumes, `stop_grace_period`, signal delivery through tini, non-root file permissions, `cap_drop`, the `mongo-init.js` script itself (the equivalent createUser command was run through the driver instead).
Redis/MongoDB wrong-password behaviour was not tested separately; the backends only connect because the credentials are correct, and startup with an unreachable dependency is covered by the Phase 4 observability tests.

## 5. Regression after the 5A changes
Working tree `/home/claude/p5/work` (after the Phase 5A source changes): a full pass before the comment-click fix gave the same numbers except the two-backend browser smoke 30/31 (the intermittent comment-selection failure, section 2). After the fix: frontend 42/42 and 6/6 consecutive two-backend browser smokes 31/31. The complete suite was not re-run on the working tree after that last fix; the staged-copy run below is the complete post-fix run.
Clean staged copy `/home/claude/p5/stage` (`npm ci` from lockfiles in backend and frontend, same commands): backend 99/99; real MongoDB + index/migration 29/29; cluster 18/18; real-dependency observability 9/9; real-Redis coordination 5/5; frontend 42/42 (5 suites); production build compiled; original smoke 32/32; Phase 2 smoke 51/51; two-backend browser smoke 31/31; process-level stack 24/24 + 5 harness checks (`/tmp/regress.sh /home/claude/p5/stage`; the run is a single pass, but the previously flaky cluster smoke also passed 6/6 consecutive runs on the working tree after its fix).
The final ZIP was extracted and compared with the staged tree (`diff -r`); the tests were **not** re-run from the extracted ZIP.

Phase 4 baseline before any change (`/home/claude/p5/work`, extracted Phase 4 ZIP): backend 99/99, MongoDB + index 29/29, cluster 18/18, observability 8/8, frontend 42/42, build ok, smokes 32/32, 51/51, 31/31.

## 6. Not run / blocked / limitations
- BLOCKED: building the images, `docker compose up`, container smoke (`qa/stack-smoke.js` in compose mode), container graceful-stop exit code. Run on a machine with registry access:
  `cp .env.example .env && <fill secrets> && docker compose -f docker-compose.yml -f deploy/docker-compose.smoke.yml up -d --build --wait` then the commands in the `images` CI job.
- Not run: the GitHub Actions workflow, hadolint/actionlint, image vulnerability scan, multi-arch builds.
- The base images are pinned by tag (`node:22-alpine`, `nginx:1.27-alpine`, `mongo:7.0`, `redis:7.2-alpine`), not by digest.
- `node-pandoc` PDF export inside the image has NOT been checked: pandoc writes PDF through LaTeX, which the image does not contain (Phase 5C will verify PDF export and decide what the image needs).
- `GOOGLE_CLIENT_ID` is a public value compiled into the frontend image; Google sign-in itself remains untested (Phase 5C).
- Compose runs a single Redis and a single MongoDB (no HA): Phase 5B.
- TLS is not terminated by this stack; put a TLS terminator in front of the lb and set `PUBLIC_*_ORIGIN` to the https origins.
