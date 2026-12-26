# Phase 5B verification - distributed resilience

Status: **B1 (MongoDB replica set) verified and packaged. B2 (Redis Sentinel), B3 (3+ instances), B4 (failure matrix) NOT started.**
Baseline: `online-document-editor-phase5-checkpoint-a.zip` (SHA-256 `2e5cefe11e988cd394400cdd1757ce871d576dc9c965555a1246fe6b516f9598`, verified before extraction). Phase 5A container execution is still BLOCKED (Docker Hub denied by the sandbox); nothing here changes that.

## B1. MongoDB replica-set resilience

### Topology actually used (real processes, nothing mocked)
- 3 x `mongod` 7.0.34 (conda-forge), `--replSet rs0`, loopback, one data directory each: member0 priority 2, member1 and member2 priority 1; all voting, data-bearing, no arbiter/hidden/delayed members; `electionTimeoutMillis` 10000 (one test environment raises it to 60000 by `replSetReconfig` so a lone primary stays primary for the scenario). Cluster default write concern: implicit `{w:"majority"}`, default read concern `local`.
- 1 x `redis-server` 7.0.15 (standalone, no auth in the test) and 2 x backend processes (`node src/server.js`) with `MONGO_URI=mongodb://127.0.0.1:p0,127.0.0.1:p1,127.0.0.1:p2/<db>?replicaSet=rs0`, real socket.io clients.
- Everything on one machine. Process counts per test environment: 3 mongod + 1 redis + 2 backends (+ the test process).
- Failover triggers: `replSetStepDown` on the primary; `SIGKILL` of the primary's mongod; `SIGKILL` of both secondaries (majority loss); `SIGKILL` of a backend instance. `replSetStepUp` is used only to speed up an election in the durability test whose election timeout is 60 s.

### Application changes (two defects found by the new tests, both fixed)
1. **Write concern was inherited from the cluster default.** With the cluster default weakened to `w:1` (as an operator can do), an update that existed only on the primary was answered `ok:true` while replication was stalled. `src/config/db.js` now requests `w:"majority"`, `journal:true` explicitly (`MONGO_WRITE_CONCERN`, `MONGO_WTIMEOUT_MS`, `MONGO_SERVER_SELECTION_MS`; a non-majority value logs a warning).
2. **A re-sent update could be acknowledged as a duplicate of a row that was not majority-committed.** Sequence demonstrated: both secondaries killed; backend 0 inserts the update row on the primary and waits for a majority; backend 0 is SIGKILLed holding the lock; the client re-sends the same update to backend 1; with read concern `local` backend 1 read the primary's uncommitted row, answered `ok:true` (duplicate), the primary was then killed and the row was lost: `FALSE ACKNOWLEDGEMENT` (test failure captured before the fix). `src/config/db.js` now reads with `readConcern: "majority"`: the re-send is not acknowledged (it hits the unique `seq` index of the uncommitted row) until the row is majority-committed, and is acknowledged for real afterwards.

### Regressions and test defects met on the way (accounting)
| What happened | Cause | Exact fix | Evidence it is fixed |
|---|---|---|---|
| Observability suite 4/9 (5 failed) after the connection-option change | NOT the connection options (bisected: removing the read concern did not help). My edit to `Cluster.startMongo()` returned early whenever `mongoUri` was set, so the standalone tests could never restart mongod after the outage test; the later tests then had no MongoDB | `useMongoUri()` sets `externalMongo`; only that flag skips `startMongo()` | `observability.test.js` 9/9 with the final `db.js` |
| First replica-set run hung forever in the SIGKILL test | helper waited for the `exit` event of a process that had already exited: a signal-killed process has `exitCode === null` | `dead(child)` checks `exitCode` and `signalCode` | the SIGKILL test now also asserts exit signal, `/proc/<pid>` gone, port closed |
| Duplicate-ack test could not show anything (resend answered "no-ack-yet") | (a) the test awaited the dead instance's acknowledgement for 60 s, so the resend ran after the primary had already stepped down; (b) SIGSTOP does not stop replication: bytes the primary had already written into the stopped secondaries' socket buffers were applied after SIGCONT, so the row survived anyway | do not await the dead instance; kill (not pause) the secondaries; 60 s election timeout for that environment | the test failed with `FALSE ACKNOWLEDGEMENT` before fix 2 and passes after |
| Stricter evidence checks: 2 failures | (a) I read `electionMetrics.stepDown.user`, a field that does not exist; (b) I asserted `Document.version == highest revision`, but `Document.version` is the legacy counter starting at 1 (`revisions + 1`, see `versionService.createVersion`) | use mongod's real signals (state-transition log `PRIMARY->SECONDARY`, `electionMetrics.stepUpCmd`/`electionTimeout`) and assert `version - 1 == highest revision` | tests pass; no revision number was burned |
| Intermittent failure in 1 of 4 early full runs (durability test 2) | `replSetStepUp` issued while the two restarted members had not yet seen each other: `Election failed` (code 125) | `stepUp()` retries that specific error until it succeeds (poll, not a blind sleep) | 3 consecutive full runs 11/11 afterwards (work tree), and 3 more on the staged tree (below) |
| Early version of the suite passed while proving less than claimed | its stepdown overlapped no write (4 clients idle between edits), a paused secondary still received data, two assertions were tautological | rewritten: 3 concurrent writers with no gap, in-flight spans vs a primary timeline, mongod's own counters/log lines, `/ready` samples | see evidence below |

### What each test proves (11 TAP tests = 9 subtests + 2 parents; file `backend/test/integration/replset.test.js`)
| # | Test | Evidence asserted |
|---|---|---|
| 1 | topology | 3 members, all `votes:1`, one primary + two secondaries, config printed |
| 2 | backends start, edit from both instances | both `/ready` 200 (`mongo:"up"`), concurrent edits converge and are in the majority-committed log |
| 3 | primary STEPDOWN, 3 concurrent writers (2 on instance 0, 1 on instance 1, 80 updates each, no gaps) | old primary logged `PRIMARY->SECONDARY`, new primary's `stepUpCmd.successful` +1, a different member is primary, every update stored exactly once, none of the acknowledged ones missing, log positions unique, instances converge, `/ready` 200 |
| 4 | primary SIGKILL during edits (two writers) | pid exited with `SIGKILL`, `/proc/<pid>` gone, port refuses connections, old primary does not answer, a surviving member counted an election-timeout election and logged "transition to primary", timeline shows a no-primary gap >= 1 s with writes in flight, an update waited for the election (not skipped), a backend answered `/ready` 503 during the gap and both are 200 afterwards without restart, 40+40 updates stored exactly once, the killed member restarts and all 3 members hold the same log |
| 5 | revisions | 3 + 10 (during a stepdown) + 10 (issued with no primary) + 3 revisions from both instances: numbers unique and gap-free, unique `(documentId, versionNumber)` index present, `Document.version - 1` equals the highest revision; requests that could not reach a primary returned 500 and stored nothing |
| 6 | restore after failover | restore 201, `restoreCount` 1 on both instances, an old-epoch update refused (`stale`), durable log of the new epoch holds the restored text |
| 7 | majority lost (both secondaries SIGKILLed, pids recorded) | update sent during the outage answered `persist` (never `ok`), surviving member shows no primary, `/ready` 503, members restarted -> both backends ready again without restart, the pending update stored exactly once after the client's re-sync |
| 8 | durability: cluster default weakened to `w:1`, secondaries paused | update NOT acknowledged within 5 s; acknowledged (`ok:true`) and durable after replication resumes |
| 9 | durability: duplicate acknowledgement | described above; ends with the re-send acknowledged for real and durable |
No test waits indefinitely for an acknowledgement: every wait is bounded (`bounded()`, `Promise.race` limits) and the dead instance's pending acknowledgement is never awaited. Cleanup is audited: after each suite every mongod pid is reaped and absent from `/proc`; `pgrep` found no mongod/redis/node left after each run.

### Commands and results
Real replica set (NOT standalone, NOT mocked): `cd backend && MONGOD_BIN=/home/claude/tools/mongo/bin/mongod node --test test/integration/replset.test.js`
Standalone mongod / in-memory models (NOT replica-set tests): `npm test` (in-memory models), `test/integration/{mongo,versionIndex,cluster,observability,coordination}.test.js` (one real standalone mongod each; redis-server for the last three).
| Suite | Directory | Command | Result |
|---|---|---|---|
| **Replica set, run 1 / 2 / 3 (consecutive, final test code)** | staged tree `/home/claude/p5b/stage` (after `npm ci`) | `node --test test/integration/replset.test.js` | **11/11, 11/11, 11/11** (9 subtests + 2 parents each), 0 failed, 0 skipped; stepdown election 186 / 64 / 65 ms; SIGKILL no-primary gap 11362 / 10778 / 10900 ms |
| Backend, in-memory models | staged tree | `npm test` | 99/99 |
| Standalone mongod + index/migration | staged tree | `mongo.test.js versionIndex.test.js` | 29/29 |
| Two-instance cluster (standalone mongod, real redis) | staged tree | `cluster.test.js` | 18/18 |
| Observability (standalone mongod, real redis) | staged tree | `observability.test.js` | 9/9 |
| Redis coordination (real redis) | staged tree | `coordination.test.js` | 5/5 |
| Frontend | staged tree | `CI=true npx react-scripts test --watchAll=false` | 5 suites, 42/42 |
| Production build | staged tree | `CI=true npm run build` | Compiled successfully |
| Original / Phase 2 browser smoke (in-memory harness) | staged tree | `qa/browser-smoke*.js` | 32/32, 51/51 |
| Two-backend browser smoke (standalone mongod + redis) | staged tree | `qa/browser-smoke-cluster.js` | 31/31 |
| Process-level stack (auth'd mongod/redis, 2 backends, nginx) | staged tree | `qa/process-stack.js` | 24/24 + 5 harness checks |

Earlier, on the WORKING tree `/home/claude/p5b/work` (before the last test-only edits: bounded waits and the `ackPromise` fix): three consecutive full replica-set runs 11/11, and observability 9/9, mongo 23/23 + versionIndex 6/6, cluster 18/18, coordination 5/5 with the final `db.js`. A first staged-tree attempt with the bounded-wait edit failed 9/11 three times in a row because of a bug in my new assertion (it read `a.settled()` after sending through the raw `send()` helper, which has nothing to report); that was fixed in the test only and the staged tree re-run from scratch (the table above). The extracted ZIP was only compared with the staged tree (`diff -r`); no test was run from the extracted ZIP. Complete logs of the three staged replica-set runs and of the regression are kept next to the ZIP in `/home/claude/p5b/evidence/` (not packaged).

### Evidence from the staged-tree replica-set run (verbatim test diagnostics)
- replica set rs0: members=3 votes=1,1,1 priorities=2,1,1 protocolVersion=1 electionTimeoutMillis=10000 initial-election=11279ms primary=member0 cluster default write concern={"w":"majority","wtimeout":0} default read concern={"level":"local"}; the APPLICATION requests w:"majority", journal:true, readConcern "majority" explicitly
- STEPDOWN (replSetStepDown on member0): mongod logged [{"oldState":"PRIMARY","newState":"SECONDARY"}] on member0 and counted stepUpCmd.successful 0->1 on member1; new primary member1; election 65ms; 240 updates from 3 writers (2 on instance 0, 1 on instance 1): 240 acknowledged first time, 0 needed a client re-send; 4 updates were in flight during the election window; max ack latency 1736ms; 44 durable rows; backend warn/error lines during the test: instance0=0 instance1=0; primaries seen in timeline: 0,1
- SIGKILL of primary member1: pid 29184 exitSignal=SIGKILL procGone=true portClosed=true; new primary member2; no-primary gap 10900ms; 4 updates in flight during the gap; slowest update waited 11026ms and was then acknowledged durable (the driver's retryable write waited for the election); /ready during the gap: [[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503],[503,503]...; readiness before [200,200], after [200,200]; 0 client re-sends; 81 durable rows; old primary restarted and all 3 members hold the same 81 rows; backend warn/error lines: instance0=0 instance1=0
- revisions: stepdown member2->1: 10/10 concurrent requests 201 (others []); primary member1 SIGKILLed, 10 requests issued with no primary: 9/10 returned 201 after 19741ms (others [500]); stored revisions 25, numbers 1..25 unique and gap-free; Document.version=26 (= revisions + 1 by design, so no number was burned); statuses of non-201 requests in the kill phase: [{"status":500,"body":{"message":"Failed to check document access"}}]
- restore after stepdown member0->1: restore 201, restoreCount=1 on both instances, stale update refused ({"ok":false,"code":"stale"}), durable text restored
- majority lost (SIGKILL of members 0,2, pids 29183,29185): states during outage [null,"secondary",null]; update sent during the outage answered {"ok":false,"code":"persist"} after 9967ms (never acknowledged as saved); /ready 503 during; members restarted -> primary elected and both backends ready after 10448ms with no backend restart; the pending update was stored exactly once after the client re-sync
- cluster default w:1, secondaries paused: update answered {"ok":false,"code":"no-ack-yet"} within 5s
- re-send to instance 1 while the row exists only on the primary: answered {"ok":false,"code":"no-ack-yet"}

### Limitations - what B1 does NOT show
- One machine, mongod 7.0.34 only, exactly 3 members; no arbiter, hidden or delayed member, no sharding, no multi-document transactions (the app uses none), no TLS/auth on the replica set.
- No network partition (processes were killed or stopped, links never cut); no clock skew; no disk-full or slow-disk tests.
- `MONGO_WTIMEOUT_MS` was not exercised (default: no wtimeout). While a majority is unavailable a write waits until the primary steps down (~10 s) and is then refused; the client re-sends.
- Requests that cannot reach any primary (election window, majority loss) are answered 500 by the REST routes after the driver's server-selection wait (about 10-20 s in these runs; default `serverSelectionTimeoutMS` 30 s). They are not saved; callers must retry.
- Read concern `majority` makes reads lag slightly behind the primary's newest uncommitted writes by design.
- 2 backend instances only here (B3 will use 3+). Redis is a single, non-HA instance until B2: a Redis failure still fails writes closed.
- This is evidence for B1 on this machine, not a statement of production readiness.

### Operational recommendations
Use a 3-member (or larger odd) replica set across failure domains; keep `MONGO_WRITE_CONCERN` at `majority`; do not lower the cluster default; alert on `/ready` 503, `collab_persist_failures_total`, `collab_fence_conflicts_total`; expect an election window of roughly the election timeout after an abrupt primary loss and a sub-second one after a planned stepdown; take backups before any maintenance; run `replSetStepDown` (not SIGKILL) for planned maintenance.
