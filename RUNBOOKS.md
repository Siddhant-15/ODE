# Operational runbooks (Phase 5B3)

Each procedure below was derived from a failure that was actually injected against real processes in B3 (see `B3_VERIFICATION.md` §5 for evidence). Commands assume the topology of `docker-compose.yml`/`deploy/`: N backends behind a load balancer, Redis (1 primary + 2 replicas) with 3 Sentinels, a 3-member MongoDB replica set. Metrics names refer to `GET /metrics` (set `METRICS_TOKEN` in production).

## 0. Recovery and health verification (use after ANY incident)

1. **Each backend:** `curl -s http://<backend>:PORT/ready` → HTTP 200 and `{"ready":true,"mongo":"up","redis":"up","coordination":"sentinel"}`. 503 = not serving collaboration; do not put it back in the load balancer.
   `coordination` must be `sentinel` in a Sentinel deployment. If it says `standalone` or `single-instance` the instance is running with the wrong environment: stop it (a silent fallback to a standalone Redis would break cross-instance locking).
2. **Redis:** `redis-cli -p <sentinel> SENTINEL get-master-addr-by-name mymaster` agrees on all three Sentinels; `redis-cli -h <primary> INFO replication` shows `role:master` and `connected_slaves:2`.
3. **MongoDB:** `rs.status()` shows exactly one PRIMARY, two SECONDARY, optime lag of seconds at most.
4. **Application counters** (`/metrics`, per backend): `redis_up` = 1; `http_5xx_total` and `collab_persist_failures_total` have stopped increasing; `collab_fence_lost_total` is expected to rise after a failover (stale holders being refused) but must plateau.
5. **Data check:** open a document edited during the incident from two browsers on different backends; edit in one, confirm the other shows it. Clients that were connected during a Redis outage may need a page reload (see §6, "known limitation").

## 1. Backend instance failure

Symptoms: LB health check fails; clients on that instance disconnect.
Measured: with a SIGKILL during editing, all clients reconnected to another backend in < 0.6 s (p50 0.43 s) and **no acknowledged update was lost**; a backend killed while it held a document lock was replaced after the lease expired (lock TTL), with the dead holder's unacknowledged write simply not acknowledged.
1. Confirm the process is gone / unhealthy (`/ready`, process manager). Do **not** wait for it to "come back" before routing traffic away.
2. Restart it. On start it is ready only when Mongo is reachable, the Redis lock client answers and the subscriber is subscribed.
3. Verify with §0 steps 1 and 4. Clients reconnect on their own; no data repair is needed. Never copy/restore data between instances: all state is in MongoDB.
Rolling deploys: stop with SIGTERM (graceful: materialises and releases locks), one instance at a time, wait for `/ready` 200 before the next. Measured: 3-instance rolling restart under load, 0 lost acknowledged updates, client recovery p50 0.42 s.

## 2. Redis Sentinel failover (Redis primary lost)

Measured: promotion 1–4 s with `down-after-milliseconds=1000` (test setting; production default 30000 → expect ≈ 30 s + election). During the window, writes fail with explicit errors (HTTP 5xx / `{ok:false}` ack) and `/ready` is 503; after promotion backends become ready on their own (observed ≈ 2–4 s after promotion) and clients recover automatically. No acknowledged update was lost.
1. Do nothing to the application. Watch `SENTINEL get-master-addr-by-name`. 
2. Bring the failed node back (`redis-server` with its old config); Sentinel re-attaches it as a replica. Wait for `master_link_status:up` and `connected_slaves:2` before touching the next node.
3. Never restart two Redis nodes at once. Restart replicas one at a time (measured: replica restarts under load cause no errors).
4. Verify with §0.
Note: replication is asynchronous; the lock key may be lost in a failover. That is safe by design: MongoDB fencing (`collabFence`) refuses the stale holder.

## 3. MongoDB replica-set failover

Measured: `rs.stepDown()` and SIGKILL of the primary member under load: the driver re-elects within seconds; no acknowledged update was lost; a few writes returned explicit errors or timed out unacknowledged and were retried by clients after recovery (p50 2.8 s, max 10.5 s for a SIGKILL of the primary).
1. `rs.status()` to find the new primary. Do not force reconfig unless a majority is lost.
2. Restart the failed member with its data directory; wait for it to reach SECONDARY (initial sync of a *new* member can take long).
3. The application needs no action. `w:"majority"` writes keep working as long as 2 of 3 members are up; with 1 of 3 up all durable writes fail explicitly (nothing is acknowledged) until a majority returns.
4. Verify with §0.

## 4. Coordination outage (Redis unreachable or no Sentinel can name a primary)

Behaviour (tested): the application **fails closed**. `/ready` → 503 (`redis:"down"`), collaboration writes are refused (explicit error acks), REST routes that need the lock return 5xx. Zero acknowledged writes were observed while coordination was down (checked in scenarios 5 and 12). There is no fallback to a local or standalone Redis.
1. Establish which layer is down: Sentinels (`redis-cli -p <sentinel> PING`), Redis primary, network.
2. **All Sentinels down, Redis primary healthy:** nothing user-visible (measured: 10 s outage, 0 errors). Restart Sentinels; no promotion is possible or needed meanwhile.
3. **Primary down and Sentinels down:** no promotion is possible. Restore the Sentinels *quickly*. IMPORTANT (measured, scenario 12): Sentinel only promotes a replica whose link to the dead primary has been down for less than `(time since Sentinel saw the primary down) + 10 × down-after-milliseconds`. If the Sentinels come back later than that after the primary died, **no replica is eligible and Sentinel retries forever** (the log shows `-failover-abort-no-good-slave`). Then restore service by **restarting the old Redis primary** (its dataset is intact; replicas re-attach) — measured recovery 40–47 s including client reconnection. The alternative, `REPLICAOF NO ONE` on the most up-to-date replica (highest `slave_repl_offset`), was not tested in B3.
4. After recovery verify with §0 and expect a burst of `collab_fence_lost_total`.

## 5. Full outage (everything down) and cold recovery

Measured (scenario 11): all backends, Redis nodes, Sentinels and MongoDB members killed with SIGKILL, then restored: no acknowledged update lost; clients reconnected within 25 s of the backends returning.
Order: MongoDB members → wait for PRIMARY + SECONDARIES → Redis nodes → Sentinels → wait for a primary → backends (each waits for `/ready`). Then §0.

## 6. Known limitation to watch for

Pub/sub is at-most-once. A client that stayed connected through a Redis outage can miss other instances' relays and, in one measured run (1 of 4 documents), stayed behind until its next sync/reload. Nothing acknowledged is lost (the durable log is complete; a reload shows everything). After a coordination incident, ask affected users to reload, or restart the backends to force every client to reconnect and resync.

## 7. Backup and restore of MongoDB (TESTED in Phase 5D: `backend/test/integration/disasterRecovery.test.js`)
MongoDB is the ONLY durable store. Redis holds locks and pub/sub (nothing that cannot be rebuilt), so it is not backed up for correctness.
**Prerequisites:** MongoDB Database Tools (`mongodump`, `mongorestore`), network access to the replica set, credentials with the `backup` / `restore` roles, free disk of at least 2x the data size.

**Backup (consistent point in time while the application keeps running):**
```
mongodump --uri "mongodb://BACKUP_USER:***@host1:27017,host2:27017,host3:27017/?replicaSet=rs0&authSource=admin" \
          --oplog --gzip --archive=/backups/ode-$(date -u +%Y%m%dT%H%M%SZ).archive.gz
```
`--oplog` is what makes the dump a single point in time on a replica set under writes (it needs a whole-instance dump: no `--db`). On a standalone `mongod` (the Compose default) `--oplog` is not available: stop the backends (or accept a non-point-in-time dump) first. Store the archive off the host, encrypted, and test restores regularly.

**Restore into new infrastructure:**
```
# 1. start the new (empty) replica set / mongod and create the application user (deploy/mongo-init.js does this for Compose)
# 2. stop every backend instance that points at it (or do not start them yet)
mongorestore --uri "mongodb://RESTORE_USER:***@newhost:27017/?replicaSet=rs0&authSource=admin" \
             --gzip --archive=/backups/ode-....archive.gz --oplogReplay --drop
# 3. point MONGO_URI at the new set, start ONE backend, check GET /ready = 200, then start the others
# 4. users re-open their documents: clients re-sync automatically (yjs-sync), nothing else to do
```
**Verify (what the test asserts, do the same by hand):** document count and a few known documents match; the newest edit you expected is present (everything acknowledged before the dump STARTED must be there; edits acknowledged during the dump may or may not be); comments, version snapshots and collaborator roles are present; a new edit is acknowledged and appears in a second browser. The durable `collabFence` counter is restored with the data, so fencing stays monotonic.
**Not tested:** `mongodump` against a sharded cluster or a data set larger than a few tens of MB; restore from a Compose standalone `mongod`; restore with authentication/TLS; Atlas/managed backups; time-to-restore at scale (measured here: 25 MB archive, seconds).
**RPO/RTO:** RPO = your backup interval (+ the oplog window if you add oplog archiving, which was NOT tested). RTO was not measured at production scale.

## 8. Redis persistence and restart (TESTED in Phase 5D)
* Compose runs Redis with `--appendonly yes --appendfsync everysec`. Verified with `fsync always`: a key written before `kill -9` is present after restart from the same data directory. `everysec` can lose up to ~1 s of Redis writes; that loses only lock/pub-sub state, never documents.
* **Total Redis data loss is safe:** Redis was killed and restarted on an EMPTY directory with persistence off while two backends and two clients were connected. Both backends returned to `/ready` = 200 without a restart, edits from both instances were acknowledged and converged, and nothing acknowledged earlier was lost.
* Sentinel failover and the "Sentinels return too late" trap are in §2 and §6 (tested in B2/B3, re-run in 5D).

## 9. Cold start after a complete outage (TESTED in Phase 5D, small data)
Every mongod member and both backends were killed with SIGKILL, then mongod members were restarted from the SAME data directories, Redis restarted empty, backends started. All 20 acknowledged edits were present exactly once and the instances agreed. Order: MongoDB members -> wait for a primary -> Redis (and Sentinels) -> backends. Backends wait for coordination and never serve a stale view meanwhile (§4).

## 10. Production configuration checks (Phase 5D)
With `NODE_ENV=production` the backend REFUSES TO START (exit 1, message on stderr) if `JWT_SECRET` is missing, shorter than 32 characters or a known placeholder, or if `CLIENT_ORIGIN` is unset or `*`. A missing `GOOGLE_CLIENT_ID` only logs a warning (sign-in answers 503). `TRUST_PROXY` must equal the number of trusted proxy hops (Compose: 1): HTTP and Socket.IO rate limits both key on the address derived from it. If it is unset, forwarded headers are ignored.
* **Google replay protection:** the SPA requests a single-use nonce (`POST /auth/nonce`) and Google embeds it in the ID token. `GOOGLE_NONCE=optional` (default) validates and consumes a nonce when present; `required` refuses tokens without one. Switch to `required` after verifying real Google sign-in in YOUR environment (that was impossible during development: no credentials).
* **PDF export** needs Chromium. **Phase 6 change:** in Compose the BACKEND image no longer contains Chromium/puppeteer; rendering happens in the separate `renderer` container (reached via `render-proxy`, `PDF_RENDERER_URL`/`PDF_RENDERER_TOKEN`). The in-process renderer (below) applies to bare-metal installs without `PDF_RENDERER_URL`: set for a bare-metal install set `PUPPETEER_EXECUTABLE_PATH`/`CHROME_BIN`. Renders run with JavaScript off, every non-`data:` request blocked in the page, host resolution disabled with a dead proxy in the browser process, and (where the host permits `unshare -n`; `PDF_NETNS=auto|off|require`) Chromium inside an EMPTY KERNEL NETWORK NAMESPACE. In the Compose container (all capabilities dropped) the kernel layer is NOT available and the backend logs `pdf.netns_unavailable`: add a container egress policy. `PDF_NETNS=require` refuses to render without the kernel layer. Remote images are written into the PDF as `[image: URL]`.

## HA overlay (Phase 6)
1. `openssl rand -base64 756 > deploy/ha/mongo-keyfile && chmod 400 deploy/ha/mongo-keyfile` (never commit); set `REDIS_SENTINEL_PASSWORD` in `.env`.
2. `docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d` (standalone mongo/redis move to profile `standalone`). Only `lb` publishes ports.
3. Check: backends `/ready` healthy; `redis-cli -p 26379 SENTINEL get-master-addr-by-name mymaster` on a sentinel; `replSetGetStatus` on a mongo member.
4. Failover test: `node qa/ha-failover.js` (kills the Redis primary then the Mongo primary). Expect ~6 s Redis and ~11 s Mongo recovery with a brief window of un-acked writes; acked writes are never lost. Verified only with substitute images.
Sessions: set `TLS_TERMINATED=1` behind TLS; `LEGACY_TOKENS=off` once clients have migrated; `GOOGLE_NONCE=off` is refused in production.

Resilience test: `node qa/ha-resilience.js` (backend kill/stop, component restarts, full-stack stop/start and SIGKILL; never removes volumes). Expect ~54 s (graceful) / ~34 s (SIGKILL) to full health on the substitute stack; all acknowledged writes must remain present exactly once. `docker kill` of every container is not a host power-loss test.
