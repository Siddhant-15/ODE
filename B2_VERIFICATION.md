# Phase 5B2 — Redis Sentinel + durable MongoDB fencing: verification

Scope: Redis Sentinel support in the backend and a durable fencing authority in MongoDB. B3 (load/soak) was **not** started.

**Provenance of the starting point.** B1 verification is *inherited* from the work-in-progress checkpoint
`online-document-editor-phase5-b2-work-in-progress.zip` (SHA-256 `3cab53a87a58f126dabb13f1018528848f852f51b914576d1fbd694401317f75`, verified at the start of this session). A separate
`online-document-editor-phase5-checkpoint-b1.zip` was **not available in this session and was not independently verified.**

## 1. Topology actually tested (all on ONE machine, real processes, nothing mocked)

| Component | What ran |
|---|---|
| Redis | `redis-server` 7.0.15: **1 primary + 2 replicas + 3 Sentinels**, `requirepass` on data nodes **and** on Sentinels, AOF `appendfsync always`, Sentinel `down-after-milliseconds 1000`, `failover-timeout 4000`, quorum 2 (`test/helpers/redisSentinel.js`) |
| MongoDB | 3 × `mongod` 7.0.34 (conda-forge) replica set, `w:"majority"` writes |
| Backends | 3 × `node src/server.js`, configured **only** by `REDIS_SENTINELS`, `REDIS_SENTINEL_NAME`, `REDIS_PASSWORD`, `REDIS_SENTINEL_PASSWORD` (no `REDIS_URL`); instance 0 preloads `test/helpers/freeze-hook.js` |
| Clients | real socket.io clients (Yjs) and real REST calls |

Not tested: Docker/Compose (container execution is blocked in this sandbox), more than one host, network partitions, TLS, Redis ACL users, Redis versions other than 7.0.15, MongoDB versions other than 7.0.34, Sentinel in containers/NAT (`announce-ip`).

## 2. What changed

* `Document.collabFence` (durable counter) and `Document.collabHeadSeq` (advisory, monotonic per epoch). `services/fencing.js`, `services/lockContext.js`.
* `coordination.withLock` takes the next fencing token from MongoDB **after** winning the Redis lease. If the token cannot be taken (MongoDB down) the operation does not run and the lease is released (fail closed).
* Every durable collaboration/restore write is conditional on the token (see §3). `collabService`, `versionRoutes` (restore, checkpoint) changed accordingly.
* Restore is conditional on the epoch it read; optional body field `expectedRestoreCount` makes a client retry conditional too (409 on mismatch).
* Sentinel support (`coordination.js`): `REDIS_SENTINELS` / `REDIS_SENTINEL_NAME` / `REDIS_PASSWORD` / `REDIS_USERNAME` / `REDIS_SENTINEL_PASSWORD` / `REDIS_SENTINEL_USERNAME`, `REDIS_STARTUP_TIMEOUT_MS`. ioredis (`role: master`, `failoverDetector`), lock client without offline queue. `REDIS_URL` together with `REDIS_SENTINELS`, a Sentinel list without a name, or a malformed address is a startup error. No fallback between modes.
* A client supervisor (see §6, defect 2). `/ready` now reports `coordination: "single-instance" | "standalone" | "sentinel"`, and is **not ready** unless the lock client answers *and* the pub/sub subscriber is ready.
* Test-only: freeze-hook points `materialize` and `restore`; `CollabUpdate` schema `writeConcern: majority`.

## 3. The fencing model

**Redis is never the authority.** The Redis lease decides who *tries* to work (avoiding contention). A Redis failover can drop an acknowledged lock key and hand out the same token value again (demonstrated in `sentinelPremise.test.js` and again end to end, §5 step 5). A paused process can also outlive its lease.

**MongoDB is.** `Document.collabFence` only ever increases:

1. Acquisition: `findOneAndUpdate({_id}, {$inc:{collabFence:1}}, {writeConcern:{w:"majority"}})`; the holder keeps the returned value *f*.
2. Every durable write is a **conditional single-document update** (atomic in MongoDB) whose filter contains `collabFence == f` **and** `restoreCount == epoch`. Token acquisition and every *committing* write use `w:"majority"`; a *claim* (the check made before an insert) uses `w:1`, because it only proves ownership at that instant and the commit that follows carries the durability and the final proof. A claim that waited for a majority would stall every insert while no majority exists (this is how the B1 majority-durability test's setup was affected, §6.6):

| Operation | Mechanism | Commit point |
|---|---|---|
| append to the log | *claim* `updateOne({fence,epoch},{$max:{collabHeadSeq:seq}})` → insert row → *commit* same conditional update | acknowledged only if the commit matched |
| duplicate acknowledgement | same conditional update before acknowledging "already stored" | |
| materialize | one `findOneAndUpdate` filtered by fence, epoch and `collabMaterializedSeq < seq` | that update |
| restore | one `findOneAndUpdate` filtered by fence and epoch, `$inc restoreCount` | that update |
| compaction / seeding | claim before inserting, fenced update of `collabMaterializedSeq`; merged-away rows are deleted only after a successful second claim | |
| checkpoint | claim before creating the version | |

After any other holder has acquired, the counter is larger, so every later conditional write of the old holder matches **0 documents**. `FenceLostError` → client sees `{ok:false, code:"persist"}`; restore/checkpoint → HTTP 409; nothing is written.

**Atomicity.** Each conditional update is atomic because it is one single-document operation in MongoDB; there is no check-then-write on the guarded state. Restore replaces `content` and bumps `restoreCount` in one such update, so a stale restorer cannot overwrite content *or* bump the epoch.

**Failure semantics.**
* Ownership cannot be proven (no lock context, token lost, MongoDB error) → refuse, never "assume".
* Duplicates/retries: a re-sent update is acknowledged as a duplicate only after a successful conditional claim; stored rows are not duplicated (tested, incl. across a failover). Yjs updates are idempotent.
* An acknowledged write is never one that was not committed under the token. The reverse is possible (below).

**Residual window — stated, not hidden.** The claim→insert→commit protocol is not one atomic multi-document operation. A holder that is paused *between its claim and its insert* and loses ownership meanwhile can still insert one row:
* in a **dead epoch** (a restore happened): the commit fails, the row is deleted by the stale holder, and in any case no reader ever reads an old epoch;
* in the **current epoch** at a free position: the row is a valid, idempotent Yjs update, is **not acknowledged** to the sender, and is relayed to peers so clients converge on what the log contains (tested: H4, end-to-end step 5).
A MongoDB transaction would close this window, but a paused process holding an open transaction would block the document's other writers for up to MongoDB's transaction lifetime (60 s default), so it was not used. Other multi-step operations (e.g. restore's pre-restore snapshot before its commit point, `createVersion` after it) are fenced at their commit point only; a lost token between steps can leave an extra, correct history row, never a lost or overwritten content update.

## 4. What Redis does and does not guarantee (asynchronous replication)

* Redis replication is asynchronous. A lock acquired and acknowledged by the primary can be missing on the promoted replica. **Tested**: step 5 kills both replicas, acquires the lock on the lone primary (`WAIT 1 300` → `0` replicas), kills the primary, a Sentinel promotes a replica that has no such key.
* Therefore **no claim is made that a Redis acknowledgement is durable across failover**, and none is needed: lock loss only causes two holders to *try*; MongoDB lets at most the highest-token holder write.
* Pub/sub is at-most-once. A relay published while an instance's subscriber is reconnecting is lost for that instance's clients; they converge at their next sync. `/ready` therefore reports not-ready until the subscriber is ready, which narrows (does not eliminate) the window.
* Writes by backends isolated together with a *partitioned but alive* old primary were **not tested** (no network partitions). Safety (MongoDB fence) does not depend on it; liveness/relay during such a partition is unverified. `min-replicas-to-write` was not configured or tested.

## 5. End-to-end results (`test/integration/sentinelFailover.test.js`)

Each step records its own evidence (`B2_EVIDENCE_FILE=<path>` writes JSON incl. Sentinel `+switch-master` lines, Redis state, fence timelines, backend log lines).

| # | Required test | Result recorded |
|---|---|---|
| 1 | Normal operation, 3 instances, `/ready` | converge; `coordination:"sentinel"`, no address/secret in `/ready` |
| 2–4 | Primary SIGKILL → **actual Sentinel promotion** → backends reconnect → collaboration continues | 3/3 Sentinels logged `+switch-master` (~2.2–2.4 s); relay works through the new primary |
| 5 | Lock **lost by a real failover**; old holder resumes | `WAIT`=0, key absent on promoted primary; new owner's fence 3→4; old holder `{ok:false,code:"persist"}`; retry converges, no loss, no duplicate |
| 6 | Stale materialize after restore | restored content preserved |
| 7 | Stale restore racing newer epoch | HTTP 409, epoch stays 1, newer content kept |
| 8 | Duplicate retries/acks (also across failover) | acknowledged, rows not duplicated |
| 9 | Lock reacquisition, fence monotonicity | strictly increasing per acquisition; continues across failover; a 100 ms sampler saw no decrease at any sampled instant |
| 10 | Graceful (SIGTERM → exit 0, no lock keys left) and abrupt (SIGKILL) termination | survivors continue; restarted instances serve all data |
| 11 | A Sentinel restarts; failover with only 2 Sentinels; returning Sentinel learns new primary | all three agree afterwards |
| 12 | **Fail closed**: primary and all Sentinels down | all 3 backends `503`/`redis:"down"`; edit refused and **not stored**, no fencing token taken; a new instance never listens and exits non-zero; recovery delivers the edit exactly once |
| – | Misconfiguration / wrong Sentinel password / wrong data password | startup fails closed |
| 9' | Replica resynchronisation | after each failover the killed primary is restarted, becomes a replica, resynchronises (`master_link_status:up`) before the next step |

Failures observed **before** the final code are listed in §6; they are the reason for two code changes and two test-harness fixes.

## 6. Defects found while building this, and how they were resolved

1. **Hazards H1–H4 (stale writers)** were red on the unmodified tree (log excerpts: `evidence/b2.1-red-run1.log`): stale holder acknowledged an old-epoch row; stale materialize overwrote restored content; stale restore bumped the epoch to 2 and replaced content; old owner acknowledged after its lock key vanished. Fixed by §3; green 3/3 consecutive runs (`evidence/b2.2-fencing-run*.log`).
2. **ioredis terminal `end` race (application defect).** When `+switch-master` arrives while a client is still re-resolving the dead primary, ioredis's failover detector disconnects the connector, the in-flight connect throws "Connection is closed", and the client becomes `end` permanently — all three coordination clients, until restart (`/ready` never recovered). Observed in 3 of 3 failing e2e runs before the fix. Fix: `supervise()` reconnects ended clients with back-off. Because the race is timing-dependent and did not fire in later e2e runs, it is covered by a **deterministic** test, `sentinelClientSupervisor.test.js`, which provokes exactly that disconnect; it fails without the fix (`evidence/b2.3-supervisor-red-without-fix.log`) and passes with it.
3. **Harness bug:** `waitForNewPrimary` returned a node index through `until()`, which treats `0` as "not yet"; a promotion of node 0 was never recognised. Fixed (boxed result).
4. **Harness assumption:** Sentinels can promote twice in a row (two leaders, consecutive epochs; captured in `evidence/b2.4-evidence-run19.json`: 33035→41675→34029 within ~1 s). The restore step now re-resolves the current primary; the "3 `+switch-master` lines" assertion became `>= 3` (the claim is "every Sentinel logged it").
6. **B1 test setup adapted (`replset.test.js`, one subtest, assertions unchanged).** "a re-sent update is NOT acknowledged as a duplicate of a row that is not yet majority-committed" killed both secondaries *first* and then expected the writer to insert a primary-only row. With B2 the writer's token acquisition is a majority write, so with no majority it stalls before inserting (fail closed). The setup now takes the token and lock while the majority is healthy, pauses instance 0 just before its insert (freeze hook), kills the secondaries, then resumes it; the row again exists on the primary only. The assertions (no false acknowledgement; the update is durable once the cluster heals) are the original ones. The suite was red on this subtest until then (`evidence/reg2-replset.log`) and 11/11 afterwards (`evidence/reg3-replset.log`).
5. Test-process mistakes corrected: per-instance `LOG_LEVEL` (backends were silent), reading a dying child's stderr before its pipe drained.

## 7. Test counts and commands

Prerequisites: `MONGOD_BIN=<mongod 7.0>` (conda-forge `mongodb=7.0`), `redis-server` and `redis-cli` on PATH; backend `PUPPETEER_SKIP_DOWNLOAD=1 npm ci`. Run from `backend/`: `npm test` and `node --test test/integration/<name>.test.js`; evidence JSON for the e2e suite: `B2_EVIDENCE_FILE=/path/evidence.json`.

Final run on the final code (`evidence/fin-*.log`, `evidence/reg3-replset.log`, `evidence/fe-*.log`):

| Suite | Result |
|---|---|
| backend in-process (`npm test`) | 99 / 99 |
| `coordination` (standalone Redis) | 5 / 5 |
| `cluster` (2 backends, standalone Redis) | 18 / 18 |
| `observability` (real dependencies) | 9 / 9 |
| `mongo` + `versionIndex` (real MongoDB) | 23 / 23 and 6 / 6 |
| `replset` (3-member MongoDB, B1 suite) | 11 / 11 |
| `fencing` (H1–H4) | 5 / 5 (also 5/5 on three consecutive earlier runs; red 0/5 on the unmodified tree) |
| `sentinelPremise` | 1 / 1 |
| `sentinelClientSupervisor` | 1 / 1 (fails without the supervisor) |
| `sentinelFailover` (3 backends, 1+2+3 Redis, 3 mongod) | 12 / 12 |
| frontend (`react-scripts test`) / production build | 42 / 42; build compiled successfully |

**End-to-end suite history, every recorded run (`evidence/b2.4-run*.log`)** — reported as it happened:
* Runs 1–9, 12 (earlier code/harness): failures of 1–11 subtests each; causes in §6 (ioredis `end` race, falsy index 0, silent backend logs, stderr read race). Run 10 happened to pass 12/12 before the supervisor existed, which shows how timing-dependent the race is.
* After the supervisor: runs 13–16 passed; run 17 and run 19 each failed 2 subtests (topology-restore wait after a Sentinel double promotion, harness defect §6.4); run 18 and 20 passed.
* After the harness fix: **runs 21, 22, 23, 24 — four consecutive 12/12 runs.**
* After the last code change (claim `w:1`): one more full run, 12/12 (`evidence/fin-sentinelFailover.log`). That makes 5 consecutive 12/12 runs on code identical or later than the harness fix; only the last used the final fencing code.
The unmodified first red run: `fencing` 0/5 (`evidence/b2.1-red-run1.log`).

## 8. Known limitations / untested assumptions

* Single machine only; no network partitions, no multi-host, no Docker/Compose run (blocked), no TLS, no ACL users, no containers/NAT.
* Residual same-epoch window of §3; pub/sub at-most-once (§4).
* The fence adds two majority writes per locked operation and one extra claim/commit pair per update: **not measured** (load/soak is B3).
* Mixed-version fleets (old code and B2 code writing the same documents) are unsupported: old code does not take or check the token.
* Documents created before B2 have no `collabFence` field; the first acquisition creates it (`$inc`), so no migration is needed.
* The e2e suite is timing-based. The record in §7 is complete; five consecutive green runs is a small sample, not a proof of absence of rare races.
* `redis-cli` is required by the Sentinel test helper.
