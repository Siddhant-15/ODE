# Online Document Editor - final release summary (end of the original five-phase roadmap)

**Phase 6 note (supersedes the image/Compose statements below):** substitute images (not the shipped Dockerfiles) were built and the Compose standalone and HA stacks were run and tested on real Docker; see `PHASE6_RESUME.md`. The shipped Dockerfiles/official images were still never built, real Google sign-in was never exercised, Compose has no TLS, and GitHub Actions never ran. The statement below is the Phase 5 text.

**Status: verified checkpoint, NOT production-ready.** Everything below was run on a single 2-vCPU Linux host over loopback. Container images were never built, Compose and GitHub Actions never ran, real Google sign-in was never exercised. Details and evidence: `PHASE5D_VERIFICATION.md`.

## Completed phases and milestones
| Phase | Delivered |
|---|---|
| 1 | Baseline audit, AI-related code removed (details: `PHASE_1_VERIFICATION.md`) |
| 2 | Hardening phase (`PHASE_2_VERIFICATION.md`) |
| 3 | Real-time collaboration hardening with Yjs (`PHASE_3_VERIFICATION.md`) |
| 4 | Multi-instance scaling, role management in sharing, comment anchors on Yjs relative positions, operational endpoints (`PHASE_4_VERIFICATION.md`) |
| 5A | Dockerfiles, Compose, CI (container execution blocked) |
| 5B-1/2/3 | MongoDB replica-set resilience, Redis Sentinel + durable fencing, 3 backends, load/stress/soak/failure injection |
| 5C | PDF export, Google sign-in hardening + logout/session revocation, comment anchoring drift fix, atomic ownership transfer, F1 relay-loss recovery |
| 5D | Security audit + fixes, performance A/B, backup/restore + DR tests, deployment audit, Google nonce, release packaging |

## Final architecture
React (CRA) + Quill 2 SPA; Node/Express API + Socket.IO; Yjs CRDT documents, every update persisted (majority) before it is acknowledged and relayed through the Socket.IO Redis adapter (pub/sub is at-most-once, so recovery uses idempotent `yjs-sync`: server `collab-resync` after subscriber reconnect, client gap detection, 30 s anti-entropy); MongoDB replica set is the only durable store (documents, update log, comments, versions, users incl. `tokenVersion`, durable `collabFence` counter, single-use sign-in nonces); Redis (+Sentinel) holds distributed locks/leases and pub/sub only; N stateless backend instances behind nginx (`X-Forwarded-For` overwritten, `TRUST_PROXY` hop count shared by HTTP and socket limiters); PDF export through headless Chromium (`puppeteer-core`) in an isolated render.

## Features implemented
Google sign-in (ID-token flow) + logout with cross-instance session revocation; documents with owner/editor/commenter/viewer roles; owner-initiated atomic ownership transfer (API only, no UI) and the legacy atomic PATCH; real-time co-editing with presence; anchored comments incl. embeds and lists (drift-tested); version history/restore; export to Markdown, DOCX and PDF; rate limiting; health/readiness/metrics; graceful shutdown; structured redacted logs.

## Test counts (all executed in this tree; skipped = 0 everywhere)
| Suite | Pass / total | Infrastructure |
|---|---|---|
| Backend unit | 113 / 113 | fake in-memory models, real Chromium + poppler for PDF content |
| Backend integration (16 suites) | 117 / 117 | real mongod (incl. 3-member replica sets), real Redis, Sentinels, 2-3 backend processes, real sockets, mongodump/mongorestore. Google tests use locally signed tokens with stubbed certificates (NOT Google) |
| Frontend (Jest) | 47 / 47 | jsdom |
| Production build | compiled successfully | |
| Browser E2E | 19 / 19 | real Chromium, 2 backend instances, real MongoDB/Redis |
One full-regression failure occurred (Redis DR test, `timeout waiting for redis up`, suspected random-port collision, not proven); the test was corrected and the full DR suite re-run 3/3 (log kept in `evidence/d-regression/`).

## Performance (same-machine A/B against the untouched B3 tree; B3's own published numbers are not mixed in)
25 simulated editors + 5 REST clients and 50 independent editors, 45 s: throughput 11.7-11.9 vs 11.8-11.9 edits/s and 48.8 vs 49.5 edits/s; ack p50 31-34 ms both; no failures, no lost/duplicate/diverged updates; run-to-run noise exceeds the difference. Per-request session check: +0.5 ms (list) to +1.3 ms (document read) at p50, one extra DB read. Resync: ~15 ms and ~12 Mongo ops per idle sync (100 clients ~ 39 ops/s steady); a 50-client herd completes in ~0.25-0.35 s. Not measured beyond 50 simulated editors, nor on multi-host hardware.

## Security findings
Fixed with red-then-green tests: PDF SSRF (3 isolation layers; kernel layer where permitted), socket rate-limit bucket shared behind a proxy, non-atomic legacy ownership PATCH, flush-before-authorise. Added: production config refusal, constant-time metrics token, sync rate limit, Google single-use nonce (optional by default, unverified against Google). Dependency criticals removed. Residual risks are enumerated in `PHASE5D_VERIFICATION.md` section 2 and `PROJECT_AUDIT.md`.

## Deployment instructions
`cp .env.example .env`, set strong secrets (`openssl rand -hex 48`), `GOOGLE_CLIENT_ID`, `CLIENT_ORIGIN`; `docker compose up -d --build --wait` then `node qa/stack-smoke.js`. **Never executed here.** Compose is a single-node topology; the HA topology that was tested exists only in the test helpers. Terminate TLS in front of the nginx lb (not provided). See README and RUNBOOKS.

## Backup and recovery (tested on real replica sets, small data)
`mongodump --oplog --gzip --archive` while live, `mongorestore --oplogReplay --drop` into a brand-new set: consistent point in time, comments/versions/roles intact, fence not regressed, system accepts edits afterwards. Redis AOF kill -9 and total Redis loss survived; SIGKILL of every mongod and backend then cold start lost nothing acknowledged. Commands and caveats: `RUNBOOKS.md` 7-9.

## Known limitations / untested production assumptions
Real Google OAuth; nonce behaviour with Google; Docker image builds, Compose, GitHub Actions; TLS, HSTS, CSP; multi-host partitions and real networks; authenticated/TLS Mongo and Sentinel; Redis `everysec` loss window; restore at scale and RTO; load beyond the tested workload; kernel-level PDF isolation inside the cap-dropped container; token in `localStorage`; no transfer-ownership UI; remaining npm advisories; per-instance rate limits; no per-document history cap.

## Recommended next steps
(1) First real container build + Compose run + CI run; (2) staging test of real Google sign-in then `GOOGLE_NONCE=required`; (3) deployable HA topology + scheduled backups + restore drill + failure matrix against it; (4) TLS/HSTS/CSP and a container egress policy; (5) jitter/lengthen anti-entropy, cap document history; (6) replace CRA, consider httpOnly cookies; (7) transfer-ownership UI.
