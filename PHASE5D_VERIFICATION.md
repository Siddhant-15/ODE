# Phase 5D verification: final security audit, performance verification, disaster recovery, deployment audit

Baseline: `online-document-editor-phase5-checkpoint-c.zip`, SHA-256 `f42aeb689355229db9bcafef4ee5ef9d5bb21d0f3cba488983481d6a326e225b` (verified with `sha256sum -c` BEFORE extraction; extracted to a fresh directory; the 5C, B3 and B2 ZIPs are untouched). Environment: 2 vCPU Linux sandbox, everything on one host/kernel (loopback). Evidence files are in `evidence/d-*` and `evidence/d-regression/`, `evidence/d-perf/`.
Words used strictly: **TESTED** = executed here with the output saved; **STATIC** = configuration read/validated but not executed; **UNVERIFIED** = not executed here.

## 1. Result summary
| Area | Result |
|---|---|
| Backend tests | **230 / 230 pass, 0 skipped** (113 unit + 117 integration in 16 suites, real mongod / redis / Sentinel / 3-member replica sets) |
| Frontend tests / build | **47 / 47 pass**; production build "Compiled successfully" |
| Browser E2E (real Chromium, 2 backend instances) | **19 / 19** (adds PDF download through the UI and live ownership transfer) |
| Security | 4 defects reproduced RED on the 5C code and fixed with regression tests; dependency criticals removed; residual risks listed in section 2 |
| Performance | no regression beyond noise in throughput/ack latency; measurable per-request overhead (+~1.3 ms p50 on an authenticated document GET); periodic resync cost quantified |
| Backup / DR | TESTED: mongodump --oplog under write load -> restore into a NEW replica set; Redis AOF kill -9; total Redis loss; SIGKILL of every mongod + backend then cold start |
| Deployment | **STATIC only**: Docker Hub is still unreachable (the daemon can be started in the sandbox but `docker pull` returns Forbidden, not circumvented); compose files validate; **no image was built, compose never ran, GitHub Actions never ran** |
| Production readiness | **Not claimed.** See sections 7 and 8. |

Test-count history: 5C reported 216 backend tests; 5D adds PDF (+3), socket/security (+2), hardening (+4), ownership (+1), Google (+1), disaster recovery (+3) = 230.

## 2. Final security audit
Method: read the code paths listed in the brief, tested attacker behaviour where it could be exercised, and for every defect ran a regression test against the UNTOUCHED 5C code first (RED) and then against the fix (GREEN).

### Defects found and fixed (all reproduced before fixing)
| # | Severity | Defect | RED on 5C | Fix | Regression test |
|---|---|---|---|---|---|
| S1 | High | PDF export: any document content (`<img src>`) made the server's headless Chromium request arbitrary URLs: SSRF to localhost, internal services, cloud metadata (blind request; internal image bodies could end up in the PDF). | `evidence/d-ssrf-BEFORE-on-5C-code.txt` (probe server was contacted) | `puppeteer-core` driving system Chromium with THREE independent layers: (1) **kernel**: Chromium is started inside an empty network namespace (`unshare -n`, CDP over stdio pipes) when the host permits it (`PDF_NETNS=auto|off|require`); (2) **browser process**: `--host-resolver-rules=MAP * ~NOTFOUND`, a closed-port proxy, loopback not bypassed; (3) **page**: JavaScript disabled, CSP `default-src 'none'; img-src data:`, request interception allowing only `data:`. Remote images are written as `[image: URL]`. **Honest scope:** layer 1 is OS-enforced but only where `unshare -n` is permitted. It is ACTIVE in this sandbox (tested) and NOT active in the Compose container (`cap_drop: ALL` forbids it): there the renderer falls back to layers 2-3, which are browser-enforced, not OS/container-enforced, and a container egress policy/firewall is still required for a real network-level guarantee (not tested). | `pdfExport.test.js` x2 (probe on 127.0.0.1 gets 0 hits; file://, 169.254.169.254, protocol-relative, `javascript:`, CSS injection, `<script>`/`onerror`/iframe text, links, malformed ops). Boundary proofs: `evidence/d-pdf-network-boundary.txt` - plain Chromium reaches localhost and 169.254.169.254 and JS `fetch` succeeds (3 probe hits); with only the flag layer 0 hits; with ONLY the kernel namespace (no flags, JS on, no interception) localhost and the metadata IP fail with `ERR_INTERNET_DISCONNECTED`, 0 hits. Not covered: local file reads: Chromium's own `file://` access is blocked by interception/CSP and no `--allow-file-access` flag is set, but a sandboxed read of local files was only tested through those layers (the `file:///etc/passwd` image case produced no content in the PDF), not by a filesystem jail. |
| S2 | High (availability) | Socket.IO connect limiter keyed on `handshake.address` = the TCP peer = the load balancer: every user behind the proxy shared ONE bucket (burst 60, 2/s), so normal reconnect storms were refused (`rate_limited`). HTTP limits did not have this bug (Express `trust proxy`). | `evidence/d-socket-limiter-BEFORE-on-5C-code.txt` | `utils/clientAddress.js` uses `proxy-addr` with the same `TRUST_PROXY` rule; with no trusted proxy, `X-Forwarded-For` is ignored (cannot be spoofed to mint buckets). | `security.test.js`: 12 distinct end users behind a trusted proxy are not throttled together, one abusive user is, spoofed XFF without a proxy does not bypass. |
| S3 | Medium | Legacy `PATCH /documents/:id/share/:userId {role:"owner"}` was a non-atomic read-modify-write (racing or stale-owner requests could move ownership twice / after the caller lost it). | `evidence/d-ownership-legacy-BEFORE-on-5C-code.txt` | Shares the atomic, majority-acknowledged conditional update used by `transfer-ownership` (`services/ownership.js`); 409 for the loser. | `ownershipTransfer.test.js`: 6 concurrent PATCH/POST across two instances -> exactly one 200, no duplicate/owner-collaborator entries, former owner refused afterwards. |
| S4 | Medium | `withDocumentAccess` flushed the document (distributed lock + durable writes) BEFORE the access check: any authenticated stranger could trigger flush work on someone else's document. | `evidence/d-authz-flush-BEFORE-on-5C-code.txt` | Authorisation first (projection `owner collaborators`), flush only for authorised users. | `hardening5d.test.js` (spy on `collab.flush`: 0 calls for refused requests, 1 for authorised). |

### Hardening added (no separate exploit)
* Production startup refusal (`config/production.js`): weak/placeholder `JWT_SECRET`, missing or `*` `CLIENT_ORIGIN` -> exit 1 (tested with a real child process).
* `/metrics` bearer comparison is constant-time.
* Per-socket `yjs-sync` rate bucket (each sync costs database reads); tested flood -> `rate` + recovery; the client already treats unknown sync errors as retryable.
* Dead code `exportService.js` and unused dependencies `html-pdf-node`, `node-pandoc`, `y-websocket` removed.

### Audit table (every item in the brief)
| Item | Finding | Evidence |
|---|---|---|
| Authentication / sessions | HS256 JWT, 7 d, `tv` claim checked against `User.tokenVersion` on every REST call and socket handshake (fail closed); logout bumps it. Residual: token lives in `localStorage` (XSS = account takeover for up to 7 d), no refresh/rotation. | `googleAuth.test.js`, browser E2E |
| Authorization / permissions | Per-request role from the Document; owner/editor/commenter/viewer matrix tested (`roles.test.js`, `security`), stranger gets 404. S4 fixed. Residual: share add/remove/role-change still check ownership on a loaded document then `save()` (a former owner racing an ownership transfer could in a microsecond window still change one collaborator entry; low). | unit + integration |
| Ownership-transfer authorization | Owner only, recipient must exist, self-transfer refused, atomic, invalid/duplicate/unauthorised refused, live sockets re-roled on both instances. | `ownershipTransfer.test.js` (6), browser E2E |
| Legacy PATCH ownership | S3 fixed. | above |
| Socket handshake | Token + `tv` + origin check + connect limiter (S2) + per-event authorization re-check on every update. | `security.test.js`, `cluster.test.js` |
| Cross-instance revocation | Logout ends sessions on every instance (tested on two real processes). Residual: the cross-instance close message rides Redis pub/sub (at-most-once). If Redis is down at the moment of logout, a live socket on the OTHER instance is not closed immediately; new REST calls and new connections are still refused (DB `tokenVersion`). Not tested under a Redis outage. | `googleAuth.test.js` test 5 |
| Redis Sentinel fail-closed | Re-run green: `sentinelFailover` 12, `sentinelClientSupervisor`, `sentinelPremise`, `coordination` 5, `cluster` 18. | `evidence/d-regression/` |
| MongoDB durable fencing | Re-run green: `fencing` 5, `listFlush`, `replset` 11. B2 fencing/persistence untouched (no change under `collabService` fencing code; only access order and the sync bucket). | same |
| Collaboration update validation | Size cap (8 MB per update), Yjs decode errors rejected, role re-checked per update, token buckets. Residual: no cap on a document's TOTAL history, so an authorised editor can grow storage (rate-limited, not bounded). | code + tests |
| Rate limiting | HTTP + socket; S2 fixed. Residual: buckets are per instance and in memory, so N instances multiply the effective limits and restarts reset them. | tests |
| Input validation / sanitisation | Titles trimmed/capped, ids validated, comment text capped, anchors validated, HTML export escapes text, colors regex-validated, PDF S1. | unit tests |
| CORS / Helmet / headers | CORS allow-list tested; Helmet headers tested (nosniff, CSP, HSTS, no `x-powered-by`). The static-site nginx sets nosniff, X-Frame-Options, Referrer-Policy but **no CSP and no HSTS**; the app's TLS is expected to be terminated in front of the lb (not provided). | `security.test.js`, STATIC |
| Secrets / environment | Scan of the tree: only `.env.example` templates; Compose refuses to start without `MONGO_*`, `REDIS_PASSWORD`, `JWT_SECRET` (verified: `docker compose config` errors). Production check above. | scan + STATIC |
| Dependencies | `npm audit fix` removed all criticals (express, body-parser, socket.io-parser/engine.io, qs, path-to-regexp, mongoose, proxy-addr ...). Backend now 11 advisories (9 high) all inside `puppeteer-core`'s `@puppeteer/browsers` (download, proxy-agent, extract-zip, basic-ftp) and `chromium-bidi`/zod: code paths the app never executes (no download, system Chromium, CDP not BiDi). Frontend 38 (13 high): Create-React-App build tooling (webpack, babel, jest, svgo...) that is not shipped to browsers; `quill 2.0.3` "XSS via HTML export" is not reachable (the app never calls `getSemanticHTML`). Recommended: leave CRA (unmaintained) for Vite. | `npm audit` output in this report's commands |

## 3. Performance regression verification
Method: the SAME `backend/load/loadtest.js` tooling and topology as B3 (3 backends, Redis 1 primary + 2 replicas + 3 Sentinels, 3-member MongoDB replica set, generator = ~13 processes on 2 vCPU), run **back-to-back on this machine against the untouched B3 tree and the 5D tree** so hardware/noise are shared. B3's published numbers (in `B3_VERIFICATION.md`) came from another time and are NOT mixed with these. Rates are lower than the B3 100-user matrix on purpose (targeted, not the whole matrix). 45 s runs. Evidence: `evidence/d-perf/`.

### 3.1 Load A/B (B3 code vs 5D code, same machine, same minute)
| run | tree | edits/s | failed | ack p50 / p95 / p99 ms | REST req/s, p50 / p95 / p99 ms | backend CPU (sum of 3, % of one core) | backend RSS max MB | mongod CPU sum % | missing/dup/diverged |
|---|---|---|---|---|---|---|---|---|---|
| mixed 25 users + 5 REST (r1) | B3 | 11.9 | 0 | 34 / 120 / 625 | 6.3, 35 / 111 / 235 | 31 | 168 | 46 | 0/0/0 |
| mixed 25 (r1) | 5D | 11.8 | 0 | 34 / 134 / 694 | 6.7, 41 / 151 / 214 | 31 | 158 | 49 | 0/0/0 |
| mixed 25 (r2) | B3 | 11.7 | 0 | 33 / 112 / 504 | 6.3, 34 / 106 / 157 | 30 | 167 | 44 | 0/0/0 |
| mixed 25 (r2) | 5D | 11.9 | 0 | 31 / 118 / 612 | 6.4, 35 / 88 / 161 | 28 | 158 | 43 | 0/0/0 |
| independent 50 users | B3 | 48.8 | 0 | 74 / 259 / 593 | - | 52 | 190 | 84 | 0/0/0 |
| independent 50 users | 5D | 49.5 | 0 | 62 / 247 / 544 | - | 52 | 175 | 92 | 0/0/0 |

Reading: run-to-run spread between the two repetitions of the same tree (e.g. REST p95 111 vs 106 for B3, 151 vs 88 for 5D) is larger than the B3-vs-5D difference. **No throughput, ack-latency, CPU or memory regression is visible at this load.** The single higher number (5D mongod CPU 92% vs 84% in the 50-user run) is one sample and not reproduced in the two mixed repetitions; it is not explained and not dismissed.
**Caveat that matters:** the load generator speaks the raw Yjs protocol; it does NOT run the browser client, so the client-side gap detection and 30 s anti-entropy are not exercised by 3.1; they are measured separately in 3.3.

### 3.2 Per-request session check (sequential, 1 backend, 1,500 requests, real replica set)
| request | B3 p50 / p95 / p99 ms | 5D p50 / p95 / p99 ms | Mongo queries per request (opcounters, B3 -> 5D) |
|---|---|---|---|
| `GET /documents/:id` (auth + access) | 11.14 / 15.69 / 21.93 | 12.42 / 17.93 / 22.82 (second run after the projection change: 12.92 / 17.68 / 26.88) | 3 -> 5 (one for the session check, one for the authorize-first lookup; the latter is now a projection) |
| `GET /documents` (auth + list) | 3.61 / 5.70 / 9.56 | 4.11 / 6.41 / 12.02 | 2 -> 3 |
| `GET /health` (no auth) | 0.95 / 1.72 / 5.32 | 0.91 / 1.48 / 5.83 | 0 -> 0 |
**Authentication overhead = one extra MongoDB read per authenticated request: about +0.5 ms (list) to +1.3 ms (document read) at p50, ~+11-14%.** The opcounter figures are noisy (replica-set background commands); the latency numbers are the reliable signal. Remediation if it ever matters: a short-TTL per-instance cache of `tokenVersion` (bounds revocation delay to the TTL) - NOT implemented, because it weakens immediate revocation.

### 3.3 Resynchronisation overhead (new in 5C, so there is no B3 number)
Topology as above, 50 connected editors, `backend/load/resyncOverhead.js`:
* **Idle anti-entropy** (what each client does every 30 s with nothing to exchange): 150 sequential syncs, p50 15.3 ms / p95 20.5 / p99 28.0, about 12 MongoDB operations per sync (background replica-set traffic of 3.7 ops/s subtracted).
* **Projection**: 100 connected clients = 3.3 syncs/s = about 39 MongoDB ops/s of steady background load. For scale, B3 at 50 independent editors (about 49 acked edits/s) was the load in 3.1. This is real, measurable, and linear in the number of open tabs.
* **Thundering herd** (everyone syncs at once, which is what a server `collab-resync` after a Redis subscriber reconnect causes): 50 clients all completed in 247-351 ms wall (per-sync p50 172-258 ms, max <= 353 ms), about 7 MongoDB ops per sync, zero failures, zero divergence.
* The new per-socket sync bucket (60 burst, 10/s) does not interfere (a client syncs about once per 30 s).
* NOT measured: backend CPU/RSS attributable to resync alone, the herd at 100+ clients, the behaviour with several hundred idle tabs. Recommended before a larger deployment: add jitter to the 30 s timer (currently fixed) and raise the interval.

## 4. Backup and disaster recovery (TESTED unless stated)
`backend/test/integration/disasterRecovery.test.js` (3 tests, real processes), commands in `RUNBOOKS.md` sections 7-9.
| Scenario | Result |
|---|---|
| `mongodump --oplog --gzip` from a 3-member replica set WHILE an editor keeps writing, then `mongorestore --oplogReplay --drop` into a **brand-new** 3-member replica set, new backends, new Redis | The dump overlapped live writes (acked 37 at dump start, 110 at dump end, 132 live in total; the test fails if there is no overlap). Restored 109 sequential markers: contiguous, a prefix of the live history, covers everything acknowledged before the dump started, nothing newer than the live data. Static documents, comments, version snapshots, collaborator roles identical; `collabFence` not lower than before; a stranger still gets 404, a viewer can read; edits after restore are acknowledged and replicate across both instances. Archive 25 MB. (`evidence/d-dr-backup-restore.json`) |
| Redis AOF (`fsync always`) `kill -9` + restart from the same directory | Key written before the kill is present; both backends return to `/ready` 200. (`fsync everysec`, as Compose uses, was not loss-tested.) |
| Total Redis data loss (restart on an empty directory, persistence off) with 2 backends + 2 clients connected | Backends recover without restart, edits from both instances acknowledged and converge, earlier acknowledged edit intact, MongoDB identical on both instances. |
| SIGKILL of EVERY mongod member, both backends and Redis, then cold start from the same data directories | All 20 acknowledged edits present exactly once, both instances agree, new edit acknowledged. |
| Sentinel failover, replica-set primary loss, backend restart, coordination outage, full outage with failure injection | Already verified in B2/B3 (30-minute soak, 12-scenario matrix); the relevant integration suites were re-run green in 5D (`sentinelFailover` 12, `replset` 11, `cluster` 18, `coordination` 5). The B3 load/soak matrix was NOT repeated. |
**Not tested:** restore of a backup taken from the Compose standalone `mongod` (no `--oplog` possible there), authenticated/TLS Mongo, data volumes beyond tens of MB, restore time at scale, oplog-archive point-in-time recovery, managed-service backups, off-host backup storage, restore drills on different MongoDB minor versions, and Redis `everysec` loss window. One failure occurred in the first full run of this suite ("timeout waiting for redis up", log kept as `int-disasterRecovery-FIRST-RUN-1-failure.log`); the test used a random fixed port, which is the suspected cause, but the root cause was not proven. After switching to an OS-assigned port the Redis test passed 3/3 alone and the whole suite passed 3/3 in a full re-run.

## 5. Deployment and infrastructure audit (STATIC; nothing was deployed)
* **Docker**: a `dockerd` can be started in the sandbox, but Docker Hub pulls return Forbidden (egress policy; not circumvented), so **no image was built and `docker compose up` never ran**. `docker compose config -q` validates `docker-compose.yml` and the smoke overlay (with dummy secrets) and fails closed when a secret is missing. `node --check deploy/mongo-init.js` OK. First action on a machine with registry access: `docker compose -f docker-compose.yml -f deploy/docker-compose.smoke.yml up -d --build --wait` then `node qa/stack-smoke.js` (as in CI).
* **Defects found and fixed in configuration**: (1) the backend image had NO Chromium, so PDF export could not work in the container (it also still installed pandoc for removed code) -> `apk add chromium font-noto font-noto-emoji`, `PUPPETEER_EXECUTABLE_PATH` (image build unverified); (2) CI's `npm run test:integration` listed only 6 of the 16 suites, so the 5B/5C/5D suites were never run in CI -> now globbed; (3) CI unit job could not run the PDF tests and would have silently skipped them -> poppler installed, skips fail the job, `npm audit --omit=dev --audit-level=critical` added (workflow YAML parses; **GitHub Actions never ran**, none of this CI is proven).
* **Topology gap (not fixed, documented):** `docker-compose.yml` runs ONE standalone mongod and ONE Redis. The HA topology that B2/B3 verified (3-member replica set, Redis primary + replicas + 3 Sentinels) exists only in the test helpers; there is no Compose/Kubernetes definition of it and no Sentinel/replica-set authentication or TLS was exercised end to end ("Redis AUTH/TLS Sentinel setups in anger" remains unverified).
* **nginx**: `X-Forwarded-For` is overwritten with `$remote_addr` (consistent with `TRUST_PROXY=1` and the S2 fix); websocket upgrade and long timeouts present; `/metrics` hidden; no TLS (plain 8080/8081), no HSTS, no CSP, no rate limiting at the proxy, no sticky sessions (not required). `nginx -t` was not run (no nginx binary here).
* **Health/readiness/shutdown/logging/metrics**: `/health`, `/ready` (503 while coordination is unavailable or shutting down), SIGTERM drains and flushes rooms and releases leases (B2/B3 + CI step, Compose `stop_grace_period 20s` > `SHUTDOWN_TIMEOUT_MS 15s`), structured JSON logs that drop tokens/e-mails/document text (tested), Prometheus-style `/metrics` with optional bearer token. No log shipping, alerting rules, or dashboards exist (thresholds are suggested in B3).
* **Process configuration**: non-root user and `cap_drop: ALL` + `no-new-privileges` in Compose; Chromium needs `--no-sandbox` in such a container (compensated by S1 measures; OS-level netns unavailable under `cap_drop: ALL`); no memory/CPU limits and no read-only root filesystem are set (recommended).

## 6. Final regression (this tree, run after all source changes)
| Suite | Result |
|---|---|
| Backend unit (`npm test`, includes PDF content tests with poppler + Chromium) | 113 / 113 |
| Integration, one file at a time: cluster 18, commentAnchors 5, coordination 5, disasterRecovery 3, fencing 5, googleAuth 8, listFlush 1, mongo 23, observability 9, ownershipTransfer 6, relayRecovery 3, replset 11, sentinelClientSupervisor 1, sentinelFailover 12, sentinelPremise 1, versionIndex 6 | 117 / 117, **0 skipped** |
| Frontend `react-scripts test` | 47 / 47 |
| `npm run build` (CI=true, warnings are errors) | Compiled successfully |
| Browser E2E `qa/browser-smoke-5c.js` (2 real backends, 2 SPA builds, 2 Chromium contexts) | 19 / 19: relay-loss recovery, PDF download via the UI with content assertions, live ownership transfer, sign-out across instances |
Not re-run (unchanged code paths, expensive): the B3 100-user matrix, the 12-scenario failure matrix, the 30-minute soak, the Phase 2/4 browser smoke scripts. The last full run of those was B3/earlier phases on different code; they are not evidence about 5D.
The first regression run had one failing test (Redis DR, above); it is reported, not hidden, and the corrected suite was re-run in full.

## 7. Outstanding limitations (assessment of each item in the brief; none removed from the audit)
| # | Limitation | Decision |
|---|---|---|
| 1 | Real Google sign-in never tested with credentials | **Unchanged and UNVERIFIED.** No credentials exist; none were fabricated. Tests use locally signed tokens with stubbed certificates (real library verification code, real MongoDB/Socket.IO; Google not contacted). Remediation: run once in staging with a real OAuth client, then set `GOOGLE_NONCE=required`. |
| 2 | OAuth replay protection / nonce | **Implemented, not verified against Google.** Single-use hashed nonces, cluster-wide atomic consumption, tested across two app instances and under a 4-way race. Default mode is `optional` (tokens without a nonce are still accepted, so replay of such tokens within the 1 h token lifetime remains possible) because enabling `required` blind could lock every user out if Google's behaviour differs from its documentation. The SPA change (`nonce` in `google.accounts.id.initialize`, fresh nonce after each attempt) is untested in a real browser against Google. |
| 3 | Legacy PATCH ownership non-atomic | **Fixed** (S3) with a red-then-green two-instance race test. Related share add/remove/role changes keep the loaded-document check (low residual, section 2). |
| 4 | PDF and ownership-transfer browser E2E | **Closed for what exists:** PDF download through the real menu with PDF-content assertions; ownership transfer verified live in two browsers on two instances, API-driven because **the product has no transfer button** (UI gap, not built: new feature). |
| 5 | Performance impact of 5C | **Measured** (section 3). Remaining: no multi-hundred-tab test, no CPU attribution for resync, no long soak with the 5C client. |
| 6 | Multi-host partitions, production infrastructure | **Unchanged and UNVERIFIED.** Everything ran on one host over loopback; no real network partition, latency, disk-failure, TLS, real LB or Kubernetes/Compose deployment was tested. |
New residual risks from this phase: PDF Chromium runs with `--no-sandbox` (mitigated by the three layers above, not eliminated; in the capability-dropped container the OS-level layer is unavailable, so add a container egress policy; no filesystem jail exists); Compose topology is single-node; 11 backend/38 frontend dependency advisories remain (reachability argued above, not eliminated); the session check adds a DB read per request.

## 8. Recommended next steps
1. On a machine with registry access: build both images, run the Compose stack and `qa/stack-smoke.js`, and let GitHub Actions run once; fix whatever the first real run finds (expect some).
2. Staging test of real Google sign-in; then `GOOGLE_NONCE=required`.
3. Define the HA topology in deployable form (replica set + Sentinels with authentication/TLS) and run the B3 failure matrix and restore drill against IT; set up scheduled `mongodump --oplog`, off-host copies and a restore rehearsal.
4. TLS termination + HSTS + a CSP for the SPA at the proxy; egress firewall for the backend container.
5. Jitter/lengthen the 30 s anti-entropy timer; consider a per-document history size cap.
6. Replace Create React App (unmaintained, most frontend advisories); consider httpOnly cookies instead of `localStorage` tokens.
7. Add an ownership-transfer UI.

## 9. Commands used (reproducible)
```
sha256sum -c online-document-editor-phase5-checkpoint-c.zip.sha256
cd backend && PUPPETEER_SKIP_DOWNLOAD=1 npm ci && (cd ../frontend && npm ci)
export MONGOD_BIN=<path>/mongod MONGO_TOOLS_DIR=<dir with mongodump,mongorestore> PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome
npm test                      # backend unit (needs poppler-utils + Chrome for the PDF tests)
npm run test:integration      # ALL integration suites (needs redis-server, mongod, mongo tools)
node load/loadtest.js --users 25 --docs 5 --rate 0.5 --rest 5 --restRate 1 --reconnectEvery 20 --duration 45 --out x.json   # run from B3 tree and 5D tree
node load/sessionOverhead.js --n 1500 ; node load/resyncOverhead.js --idle 150
NODE_PATH=$(npm root -g) node qa/browser-smoke-5c.js   # needs playwright + Chromium
cd frontend && CI=true npx react-scripts test --watchAll=false && CI=true npm run build
```
Gotchas: without `MONGOD_BIN` the integration suites SKIP (that is not a pass); `rsync` is absent here (use tar); never run `spawnSync` for long child processes inside a test that owns piped children (it deadlocked the dump test until replaced by an async spawn).
