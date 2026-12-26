# B3 verification: load, stress, soak and failure injection (Phase 5B3)

Everything below was measured on ONE small machine running the whole topology plus the load generator. These are single-machine, hardware-bound numbers. **They do not establish production readiness** and must not be extrapolated to real hardware (see §9).

## 1. Environment (recorded, not assumed)

| item | value |
|---|---|
| Hardware | 2 vCPU (Intel Xeon @ 2.10 GHz), 7.8 GB RAM, Linux 6.18 (Firecracker sandbox) |
| Software | Node v22.23.4, redis-server 7.0.15, mongod 7.0.34, socket.io + ioredis/node-redis as in B2 |
| Topology (real processes, all on the same 2 vCPU) | 3 backends, Redis 1 primary + 2 replicas + 3 Sentinels (`down-after-milliseconds=1000`, `failover-timeout=4000`), 3-member MongoDB replica set (`w:"majority"` durable writes), plus the load generator = ~13 processes |
| Load generator | one Node process (`backend/load/`), real Socket.IO clients (websocket transport) and real HTTP; Yjs documents; unique marker per edit |
| Rate limiters | RAISED for the runs (HTTP global/auth/create/share/export/write limits and socket connect/update buckets set to 1e9) so the load measures the backend and not the limiter. This changes behaviour under test and is recorded in every result file (`limitsRaised`). Production defaults (`RATE_LIMIT_*`, `SOCKET_*`) were not load-tested. |
| Sampling | every 5 s (10 s in the soak): `/proc` CPU ticks and RSS per backend/redis/mongod process, `/proc/<pid>/fd` count, Redis `INFO`, Mongo `serverStatus` connections, backend `/metrics`, load-generator event-loop lag. Sampling itself costs CPU. |

A "user" in the tables is one connected editor (one socket). CPU% is of ONE core (200% = whole machine). Because ~13 processes plus the generator share two cores, **machine-wide CPU saturation, not any single backend, is the limit** (load average 12-16 on 2 cores at 100 users).

## 2. Commands (all reproducible; results are JSON files in `evidence/b3/`)

```
cd backend && export MONGOD_BIN=<path to mongod>      # redis-server/redis-cli must be on PATH
node load/loadtest.js --users 50 --docs 25 --rate 1 --duration 45 --out result.json      # one workload
OUT=evidence/b3/progressive DUR=45 load/progressive.sh                                   # the 12-run matrix (sequential)
node load/summarize.js evidence/b3/progressive                                           # table below
node load/failures.js [--only 3,5,12] --out failures.json                                # 12 failure scenarios under load
node load/soak.js --minutes 30 --users 30 --docs 6 --rate 1 --rest 6 --out soak.json    # soak with injected failures
node load/soaksummary.js evidence/b3/soak.json
```
Options of `loadtest.js`: `--users --docs --rate(edits/s/user) --duration --rest(REST actors) --restRate --reconnectEvery(s) --backends --keepSocketLimits`. Workloads: `same-N` (N editors on ONE document, 0.5 edits/s each), `indep-N` (N editors over N/2 documents, 1 edit/s each), `mixed-N` (N editors over N/5 documents at 0.5 edits/s, plus N/5 REST actors at 1 op/s doing create/rename/list/version create/restore/comments and outsider permission probes, plus every editor dropping its socket and re-syncing on average every 20 s with offline edits). Collaboration persistence is the autosave path (updates are stored before they are acknowledged and the document is materialised in the background), so "concurrent autosave plus collaboration" is exercised by every editing run.

## 3. Progressive load (B3.2): measured, BEFORE the doc-list fix (defect D1, §6)

45 s per run (this matrix ran with the first version of `load/lib.js`; the recovery/timeout logic in `Editing` and the status-0 fix in the authz probe were added afterwards for §5/§6, the 12 results above are unchanged and still valid: the mixed runs' reconnect path only re-synced and every acknowledged marker was verified), strictly sequential, fresh infrastructure per run. ack = socket round trip from edit to acknowledged-stored; sync = edit to visible in a peer on a *different* backend.

| run | users/docs | ops/s | ok/failed | reconn | ack p50/p95/p99 ms | sync p50/p95/p99 ms | REST req/s, p50/p95/p99 ms | backend CPU% mean/max | backend RSS MB max | mongod CPU% max | gen lag max ms | consistency (missing/dup/diverged) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| indep-10 | 10/5 | 9.9 | 457/0 | 0 | 24.4/61.5/141 | 25/63.7/145.1 | - | 6.8/6/5.7 (max 10.2) | 146.3 | 13.4 | 1 | 0/0/0 |
| mixed-10 | 10/2 | 4.8 | 233/0 | 22 | 25.3/99.3/242.7 | 25.3/99.5/242.9 | 2.7, 34.6/64.1/145.2 | 5.6/5.4/4.6 (max 10) | 135.1 | 10.6 | 4 | 0/0/0 |
| same-10 | 10/1 | 4.9 | 228/0 | 0 | 26/95.4/284.9 | 26.2/96/286.4 | - | 4.3/3.5/3.5 (max 8) | 149.6 | 7.4 | 5 | 0/0/0 |
| indep-25 | 24/12 | 23.5 | 1089/0 | 0 | 29.2/80.8/295.1 | 30/83.7/298 | - | 10.8/10.7/10.7 (max 14.4) | 163.8 | 28.6 | 1 | 0/0/0 |
| mixed-25 | 25/5 | 11.7 | 569/0 | 59 | 31.6/118.5/540.3 | 31.9/119.5/540.5 | 6.7, 38.2/123/177.4 | 10.6/10.1/9.9 (max 15.4) | 168.5 | 21.8 | 2 | 0/0/0 |
| same-25 | 25/1 | 11.9 | 571/0 | 0 | 28.2/125.4/651 | 26.6/122.8/650 | - | 7/6.7/6.7 (max 10.8) | 150.1 | 14.2 | 3 | 0/0/0 |
| indep-50 | 50/25 | 49.6 | 2299/0 | 0 | 52.4/193.3/619.8 | 54.7/203.1/651.8 | - | 17.4/17.2/16.8 (max 24) | 188.4 | 50 | 2 | 0/0/0 |
| mixed-50 | 50/10 | 23.9 | 1169/0 | 113 | 56.1/337.4/1148.8 | 57.4/343.5/1149.2 | 12.4, 66.9/252.1/558 | 17.5/15.6/16.9 (max 24.4) | 202 | 38.6 | 2 | 0/0/0 |
| same-50 | 50/1 | 24.1 | 1148/0 | 0 | 96.8/552.8/1135.2 | 82.6/529.2/1144.2 | - | 10.5/10.4/10.2 (max 13.6) | 161.8 | 24.2 | 30 | 0/0/0 |
| indep-100 | 100/50 | 94.8 | 4395/0 | 0 | 304.6/1273.5/1899.8 | 322.2/1311.6/1909 | - | 25.8/25.3/25.2 (max 35.6) | 208.9 | 60.8 | 12 | 0/0/0 |
| mixed-100 | 100/20 | 42.5 | 2083/0 | 203 | 617.2/2711.1/4613.6 | 625.5/2715.4/4617.5 | 19.6, 276.2/3732.6/6484.6 | 28.4/28/27.4 (max 36.2) | 204.7 | 54.7 | 18 | 0/0/0 |
| same-100 | 100/1 | 27.4 | 1394/0 | 0 | 3589.7/5717.1/6768.9 | 976.4/4331.9/6206.2 | - | 11/11/10.2 (max 30.6) | 187 | 102.1 | 4680 | 0/0/0 |

**Findings.**
* **Correctness held at every level**: 0 failed writes, 0 acknowledged-but-missing, 0 duplicated, 0 diverged documents, 0 unauthorized writes, 0 HTTP 5xx, 0 fence-lost, 0 persist failures, 0 socket rate-limited in all 12 runs (a fresh client on another backend read the durable log back and found every acknowledged marker exactly once).
* **Highest tested workload: 100 concurrent connected editors** (all three workload shapes completed without errors). Latency, not correctness, degrades: p99 ack 1.9 s (indep-100) and 4.6 s (mixed-100). Climbing latency with low per-process CPU means the 2-vCPU machine itself is saturated (load average 12-16).
* `same-100` is **generator-limited, not a server result**: the load generator's own event-loop lag reached 4.7 s, so its p50 ack of 3.6 s mostly measures the generator. Per-document throughput of 100 editors on one document was 27 ops/s on this box; the same-document runs at 10/25/50 are valid (generator lag <= 30 ms).
* Ops/s is offered load for ack-bound runs: 10/25/50/100 independent editors achieved 9.9/23.5/49.6/94.8 ops/s (offered 10/25/50/100), i.e. the server kept up with the offered rate to 100 users (while latency rose); mixed runs offer half the edit rate, so their ops/s is lower by design.
* Not escalated beyond 100 (the brief's top level); no instability stop was triggered, so **the true limit of this machine was not found, only a lower bound**.
* CPU at 100 users (indep): backends ~25% each of one core (76% total), mongod ~80% total, Redis ~8% total. MongoDB (three members on the same two cores, majority writes) is the largest consumer. Backend RSS 140-210 MB; mongod 160-170 MB.

## 4. Defect found by load and fixed (D1: `GET /documents` flushed every active room)

* **Symptom (before):** at 100 users `doc.list` p50 2.77 s / p95 6.57 s / p99 7.40 s while every other REST op had p95 < 700 ms.
* **Cause:** `GET /documents` called `collab.flushAll()`, i.e. acquired the distributed lock, incremented the durable fence and materialised **every active room on that instance**, not just the caller's documents. One list call cost O(all active rooms) locked majority writes and competed with editors for locks.
* **Reproduced** with a real-process regression test (`test/integration/listFlush.test.js`: 1 backend, real mongod + redis, 8 unrelated active rooms with unflushed edits, user B lists their one document): BEFORE the fix the call performed **9 locked operations** (8 unrelated + 1 own) and the test failed (`evidence/b3/defect1-listflush-BEFORE.txt`); AFTER: <= 1, test passes (`...-AFTER.txt`), and the caller's own unflushed edit is still reflected in the list.
* **Fix:** `collab.flushFor(ids)` flushes only local rooms of the documents the caller can see (`documentRoutes.js` first selects the caller's visible document ids, so authorization is unchanged: the same `owner`/`collaborators` filter is used). `flushAll` remains for shutdown. B2 fencing semantics were not touched.
* **After (same workload `mixed-100`, same machine, rerun once, `evidence/b3/after-fix/`):**

| metric (mixed-100) | before | after |
|---|---|---|
| doc.list p50 / p95 / p99 | 2766 / 6575 / 7400 ms | 55 / 204 / 292 ms |
| all REST p50 / p95 / p99 | 276 / 3733 / 6485 ms | 99 / 432 / 740 ms |
| editing ack p50 / p95 / p99 | 617 / 2711 / 4614 ms | 127 / 1124 / 2104 ms |
| REST req/s, edit ops/s | 19.6, 42.5 | 25.6, 46.3 |

| mixed-100 | 100/20 | 46.3 | 2264/0 | 244 | 127.2/1124/2103.9 | 129.8/1129.2/2107.9 | 25.6, 99.1/432.1/740.3 | 25.1/25/24.3 (max 33.8) | 206.1 | 51.4 | 9 | 0/0/0 |

Only `mixed-100` was rerun after the fix (the other runs do not call the list endpoint, so their code path is unchanged). Single run each; run-to-run variance on this box was not measured, so treat the improvement as large (>10x on doc.list) and the smaller figures as indicative.

## 5. Failure injection under load (B3.3): real processes, real persistence

Each scenario: 12 editors over 4 documents at 2 edits/s each plus 4 REST actors (including outsider authorization probes), 6 s warm-up, injection, 6 s steady state, stop, heal infrastructure, then durability check (a fresh client on a different backend must hold every acknowledged marker exactly once; all live clients must converge). An edit is "acknowledged" only when the server acked it, or later when a successful `yjs-sync` re-delivered it; unacknowledged edits are never counted. Clients reconnect (round-robin to another backend), join and sync like the product client. Raw results: `evidence/b3/failures-run1.json` (all but #5/#12), `failures-5-12.json`.

| # | scenario | sent | acked | explicit errors | un-acked timeouts | client recoveries n / p50 / max ms | acked while coordination down | unauthorized writes | missing acked / dup / diverged | result |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | kill one backend (SIGKILL) during editing | 549 | 548 | 0 | 1 | 4 / 432 / 456 | n/a | 0 | 0 / 0 / 0 | PASS |
| 2 | kill a backend while it HOLDS a document lock (frozen mid-locked-write, then SIGKILL) | 541 | 538 | 0 | 3 | 4 / 557 / 565 | n/a | 0 | 0 / 0 / 0 | PASS |
| 3 | kill the Redis primary; Sentinel must promote | 618 | 602 | 16 | 0 | 16 / 1406 / 3648 | n/a | 0 | 0 / 0 / 0 | PASS |
| 4 | stop ALL Sentinels for 10 s (Redis primary stays up) | 629 | 629 | 0 | 0 | 0 / null / null | n/a | 0 | 0 / 0 / 0 | PASS |
| 5 | Sentinels down AND Redis primary killed, Sentinels return after 5 s (promotion possible): app must FAIL CLOSED during the window, then recover | 385 | 364 | 21 | 0 | 21 / 7234 / 9796 | 0 | 0 | 0 / 0 / 1 | **FAIL: 1 document did not converge** |
| 6 | restart both Redis replicas (one at a time) | 551 | 551 | 0 | 0 | 0 / null / null | n/a | 0 | 0 / 0 / 0 | PASS |
| 7 | step down the MongoDB primary | 399 | 399 | 0 | 0 | 0 / null / null | n/a | 0 | 0 / 0 / 0 | PASS |
| 8 | restart (SIGKILL) the MongoDB primary member | 485 | 473 | 2 | 10 | 12 / 2795 / 10467 | n/a | 0 | 0 / 0 / 0 | PASS |
| 9 | disconnect ALL clients mid-edit (network loss), reconnect later | 396 | 396 | 0 | 0 | 12 / 139 / 329 | n/a | 0 | 0 / 0 / 0 | PASS |
| 10 | rolling restart of all backends (SIGTERM, one at a time) during collaboration | 642 | 640 | 0 | 2 | 35 / 424 / 537 | n/a | 0 | 0 / 0 / 0 | PASS |
| 11 | FULL outage: kill every backend, Redis node, Sentinel and MongoDB member, then recover all | 420 | 419 | 0 | 1 | 12 / 22599 / 24253 | n/a | 0 | 0 / 0 / 0 | PASS |
| 12 | Sentinels down AND Redis primary killed, Sentinels return after 14 s (> 10 x down-after): Sentinel refuses to promote; app stays FAIL CLOSED until the old primary is restored | 310 | 298 | 11 | 1 | 12 / 42265 / 47520 | 0 | 0 | 0 / 0 / 0 | PASS |

**Invalid runs, kept for transparency.** The first attempt at #5 crashed in my harness (`rs.primaryIndex()` asks the Sentinels I had just killed). Two reruns then timed out waiting for readiness: that was a real Sentinel property (below), not an app defect, and led to splitting the scenario into #5 (short outage) and #12 (long outage). `evidence/b3/diag-5.json` was overwritten by later diagnostics; the Sentinel log evidence is quoted below.

**What this proves**
* **No acknowledged update was lost in any of the 12 scenarios** (0 missing, 0 duplicated), including SIGKILL of a backend, of a backend holding a lock, of the Redis primary, of the Mongo primary, rolling restarts and a full-infrastructure outage.
* **Fail closed**: while coordination was unavailable `/ready` returned 503 on all backends (`redis:"down"`, `coordination:"sentinel"`) and **0 edits were acknowledged** in the outage windows of #5 and #12. Coordination mode stayed `sentinel` throughout: no silent standalone-Redis fallback was observed (the `/ready` payload and `redis.error client=... mode=sentinel` logs show it).
* **Unauthorized writes: 0** across every scenario (outsider rename/comment/restore probes all refused with 403/404; errors during outages are 5xx or connection refused, never success).
* **Clients recover or get explicit errors**: failed acks carried `ok:false` (`error`/`persist`); un-acked timeouts were retried by sync after reconnect; 0 client recoveries failed.
* **Sentinel promotion** 1.6 s in #3 (with the test's 1 s down-after); backends were ready again about 2-3 s later.
* **Sentinel property found (#12):** if the Sentinels return more than ~`10 x down-after-milliseconds` after the primary died, no replica is eligible (replica link-down time 102 s vs Sentinel's SDOWN age + 10 s) and Sentinel loops on `-failover-abort-no-good-slave` forever. Redis stays without a primary; the app correctly stays fail-closed. Recovery needed an operator to restart the old primary (40-47 s). See `RUNBOOKS.md` §4. This is Redis Sentinel behaviour, not changed by the application.
* **Not exercised by injection (covered by the B2 real-process tests, rerun in §8):** stale fencing tokens cannot commit and restores cannot be overwritten by a stale holder (`fencing.test.js` H1-H4, `sentinelFailover.test.js`). B3 did not create *stale holders under load*; scenario #2 killed a lock holder but a killed process cannot resume.

**Open finding F1 (NOT fixed): live clients can stay behind after a Redis outage.** In #5, 1 of 4 documents had live clients that had not converged when verified (nothing acknowledged was lost: a fresh client reading the durable log saw every marker). Cause: cross-instance relay uses the socket.io Redis adapter's pub/sub, which is at-most-once; a relay published while an instance's subscriber is down is not redelivered, and neither the product client (`collabSession.js` syncs only on reconnect/error) nor the server notices the gap. This is the documented B2 limitation (§4 of B2_VERIFICATION), now measured: it occurred 1 time in the 12 scenarios + 5 injections in the soak (the soak did not diverge: 0 of 6 documents). Mitigation today: reload / backend restart (RUNBOOKS §6). A real fix needs a client-side anti-entropy (periodic state-vector sync or gap detection) and/or server-side resync on resubscribe; not implemented in B3 because it changes client protocol behaviour and could not be covered by a regression test in the remaining budget.

## 6. Soak (B3.4): **30 minutes 5 seconds actual** (one run; not longer)

Config: 30 editors over 6 documents at 1 edit/s each, 6 REST actors at 0.5 op/s (including outsider probes), every editor dropping/re-syncing its socket every ~30 s on average, 3 backends with an event-loop-delay probe (`load/eld-hook.js`, test-only preload), failures injected at minute 5 (#1 kill backend), 10 (#3 Redis primary kill), 15 (#7 Mongo stepDown), 20 (#10 rolling backend restart), 25 (#5 Sentinels down + primary kill). Files: `evidence/b3/soak.json`, `soak.log`.

| measure | result |
|---|---|
| edits sent / acknowledged / explicit errors / un-acked timeouts | 53,424 / 53,351 / 70 / 3 (the 73 un-acked edits were re-delivered by sync; 0 lost) |
| client reconnects / recoveries / failed recoveries | 1,781 / 1,944 / 0 |
| ack latency p50 / p95 / p99 / max | 52.9 / 169.6 / 280.9 / 1,599 ms |
| cross-backend sync delay p50 / p95 / p99 / max | 51.1 / 193 / 3,308 / 15,003 ms (tail = failure windows) |
| consistency after the soak | 6 documents, 55,205 acknowledged markers checked: **0 missing, 0 duplicated, 0 diverged** |
| unauthorized writes | 0 |
| REST | 6,969 requests; non-2xx/404 results only during injections (5xx and connection refused); 19/16/14 5xx counted by the three (restarted) backends; REST statuses were not timestamped so I cannot prove every 5xx lies inside an injection window |
| injected failures, recovery to all-ready | #1 11 s, #3 17 s, #7 5 s, #10 18 s, #5 23 s |
| backend RSS | stable per process between restarts (about 177-185 MB for 20 min); steps up after restarts to a flat 224-297 MB plateau that held for 10+ minutes. **No linear growth observed in 30 min**, but 30 min cannot rule out a slow leak; the steps are consistent with heap high-water after reconnect storms and larger loaded documents |
| file descriptors per backend | 57-70 steady, peak 83 right after a restart; no growth |
| Redis | keys 4-7 (locks only, no accumulation), used memory 2.6-2.8 MB, clients 16 max |
| MongoDB connections (all backends, primary) | 45 -> 56 max, tracks backend restarts; no growth while stable |
| mongod RSS | 287 -> 515 MB (WiredTiger cache warming, 30 min is too short to see its plateau) |
| event-loop delay of the backends (p99 per 10 s, includes the 10 ms probe resolution floor) | about 14 ms normally (i.e. about 4 ms of real delay), maxima 190-520 ms during restarts/failovers |
| load-generator event-loop lag | max 9 ms first 5 min, 125 ms last 5 min |

## 7. Bottlenecks, tested capacity, recommended thresholds

* **Tested capacity (this 2-vCPU machine only):** 100 concurrent editors, up to ~95 acknowledged edits/s (independent documents), ~46 edits/s plus ~26 REST ops/s mixed, zero errors; 30 editors + 6 REST actors for 30 minutes with failures injected every 5 minutes, zero acknowledged loss. Limit not reached (no instability), latency p99 was 2-5 s at 100 users.
* **Bottleneck:** total machine CPU (MongoDB x3 + backends + Redis + generator on two cores). Within that, MongoDB majority writes are the largest consumer. The doc-list flush (D1) was the one application-level hotspot and is fixed.
* **Per-document fan-out** (one document with many editors) is generator-bound at 100 on this box; the real single-document ceiling was not isolated.
* **Recommended operational thresholds** (derived from what was observed; tune against your own hardware): alert when `/ready` is 503 for > 30 s on any backend; `redis_up` = 0 for > 15 s; `http_5xx_total` rate > 0 for > 2 min outside deploys; `collab_persist_failures_total` increasing for > 1 min; ack p99 > 1 s sustained (observed healthy p99 ~0.3 s at 30 users); backend RSS growing monotonically for > 1 h; Mongo connections growing without backend restarts; Redis key count growing beyond ~2 x active documents (locks should disappear). Set Sentinel `down-after-milliseconds` knowing the 10x rule (§5) and keep the Sentinels' own restarts out of primary-failure windows.

## 8. Regression after the B3 change

Run on the final B3 working tree with `MONGOD_BIN` set (a run with it unset SKIPS and prints `pass 0`; one such run happened and was not counted, the suite was rerun). Raw status: `evidence/b3/regression/status.txt`. All exit 0.

| suite | tests / pass / fail / skipped |
|---|---|
| unit | 99 / pass 99 / fail 0 / skipped 0 |
| mongo | 23 / pass 23 / fail 0 / skipped 0 |
| versionIndex | 6 / pass 6 / fail 0 / skipped 0 |
| cluster | 18 / pass 18 / fail 0 / skipped 0 |
| observability | 9 / pass 9 / fail 0 / skipped 0 |
| coordination | 5 / pass 5 / fail 0 / skipped 0 |
| listFlush | 1 / pass 1 / fail 0 / skipped 0 |
| fencing | 5 / pass 5 / fail 0 / skipped 0 |
| sentinelPremise | 1 / pass 1 / fail 0 / skipped 0 |
| sentinelClientSupervisor | 1 / pass 1 / fail 0 / skipped 0 |
| replset | 11 / pass 11 / fail 0 / skipped 0 |
| sentinelFailover | 12 / pass 12 / fail 0 / skipped 0 |

Backend unit 99, integration (mongo 23, versionIndex 6, cluster 18, observability 9, coordination 5, replset 11, fencing 5, sentinelPremise 1, sentinelClientSupervisor 1, sentinelFailover 12) plus the new listFlush 1 = **191 tests, 0 failures, 0 skipped**. The frontend was not changed in B3 and its suite (42 tests, B2) was not rerun in the final regression.

## 9. Untested production assumptions (explicit)

Separate hosts/NICs and real network latency or partitions (everything was loopback on one kernel); real disk fsync behaviour and storage failure; MongoDB with data volumes beyond a few hundred MB, index growth, compaction behaviour over days; soak longer than 30 minutes (no multi-hour/day run, slow leaks, WiredTiger steady state); more than 3 backends or more than 100 editors; production rate-limit defaults under load; the nginx/ALB layer, TLS, sticky sessions; browser clients (the load generator reimplements the Yjs client protocol, so frontend rendering, `collabSession.js` behaviour and its resync timing were not load-tested); Redis AUTH/TLS Sentinel setups in anger; `REPLICAOF NO ONE` manual promotion; stale-holder races under load (only in the deterministic B2 tests); the export (PDF/DOCX) and Google sign-in paths under load; a Sentinel quorum loss with a *replica* primary split-brain (network partition). Do not read any number here as a capacity plan.

## 10. Files added or changed in B3

`backend/load/` (`lib.js`, `loadtest.js`, `progressive.sh`, `failures.js`, `soak.js`, `soaksummary.js`, `summarize.js`, `eld-hook.js`), `backend/test/integration/listFlush.test.js`, `backend/src/services/collabService.js` (`flushFor`), `backend/src/routes/documentRoutes.js` (list uses `flushFor`), `RUNBOOKS.md`, `evidence/b3/`, this file, HANDOFF/CHANGELOG/PROJECT_AUDIT.
