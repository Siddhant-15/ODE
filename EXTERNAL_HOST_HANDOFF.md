# External host handoff — Phase 6 shipped-deployment verification

**Status: BLOCKED / UNTESTED.** Nothing below has been run against the shipped Dockerfiles or official images. The sandbox that prepared this package had no Docker registry access. The application is **not** production-ready until the report from this procedure shows every gate VERIFIED. Do not use substitute images (`deploy/local-substitute/`, `*:local`).

## 1. Host requirements
Ubuntu 22.04/24.04 (or similar Linux), x86_64, outbound access to Docker Hub (`registry-1.docker.io`, `auth.docker.io`), npm and `ghcr.io` (Trivy DB). Details: `docs/phase6-external-verification/HOST_REQUIREMENTS.md`.
**REQUIRED — `00-preflight.sh` prints FAIL (PREFLIGHT FAILED) without these:** Docker Engine + Compose v2 plugin **≥ 2.24** (the engine must support network option `gateway_mode_ipv4=isolated`; tested engine 29.9.2; rootless Docker is unsuitable for step 4), `node` 22, `npm`, `openssl`, `curl`, ≥ 15 GB free disk, a complete extracted project tree, and Docker Hub reachable.
**OPTIONAL — preflight only WARNs; the checks that need them end BLOCKED, PARTIALLY_VERIFIED or UNTESTED, never VERIFIED:** `pdftotext` (`apt install poppler-utils`; deploy and browser E2E), Playwright + Chromium installed globally (`npm i -g playwright && npx playwright install --with-deps chromium`; browser E2E), host `mongod` ≥ 7 + `mongodump` and `redis-server` ≥ 7 + Chromium (backend regression: integration tests SKIP without them), `iptables` + `nsenter` + `br_netfilter` loaded with `/proc/sys/net/bridge/bridge-nf-call-iptables`=1 and **root** (step 4), `trivy` ≥ 0.50 (step 6), real Google credentials (Google check), `unzip` (needed to unpack the archives).
**NOT checked by preflight — check yourself:** ≥ 8 GB RAM, ≥ 4 CPUs, free ports 8080, 8081, 8443, 8444 and 127.0.0.1:27018, access to `ghcr.io`.

## 2. Archives (move both; verify BEFORE extracting; stop on any mismatch)
| File | Bytes | SHA-256 |
|---|---|---|
| `online-document-editor-phase6-wip4.zip` (application baseline, immutable) | 1,163,771 | `131f50dbb72722069a495c198f00d5de34f2974d3fbe92a27d3bdc25059d4a9e` |
| `phase6-external-verification-v5.zip` (overlay incl. this file) | see sidecar | A file cannot contain its own hash: compare `sha256sum phase6-external-verification-v5.zip` with the sidecar `phase6-external-verification-v5.zip.sha256` **and** with the SHA-256 given to you with the handoff message / in `PHASE6_RESUME.md` (outside the archive). All three must agree. |

**Never use** `phase6-external-verification-v4.zip` (SHA `4c054ab91e3b40edf49783d7cc032f42921e666453fb0659bfa5d73796b39430`, superseded by v5: its `03-run-suites.sh` would write the renderer token into the evidence), `phase6-external-verification-v3.zip` (SHA `dc1de6a18b300acfffd0481bde3c9dde6e78127010cff2a0df1a77a7ded36a3c`, superseded), `phase6-external-verification-v2.zip` (SHA `0506296a0252f8cdc28387fa3280403031062d1b461b8d308574c8690562bce2`, superseded), `phase6-external-verification.zip` (v1, SHA `10594fb4d474cbd8c319b7cf248af42d43374955017d5dbcd02bb8cf38d503ce`) or the obsolete `f4b21577cb16c683cf2ade0d64f69ed829a7bf3d77f215de49b6fc9fdd4b18a4` package.

## 3. Fresh extraction + overlay
```bash
mkdir -p ~/ode-verify && cd ~/ode-verify             # must be NEW and empty
echo "131f50dbb72722069a495c198f00d5de34f2974d3fbe92a27d3bdc25059d4a9e  online-document-editor-phase6-wip4.zip" | sha256sum -c -
sha256sum -c phase6-external-verification-v5.zip.sha256   # then compare the printed hash with the one you were given separately
mkdir app && cd app
unzip -q ../online-document-editor-phase6-wip4.zip   # if it creates a single top dir, cd into it
unzip -o -q ../phase6-external-verification-v5.zip   # overlay replaces exactly 4 files: .gitignore, qa/deploy-e2e.js, qa/ha-failover.js, qa/ha-resilience.js
ls deploy/external-verification/0?-*.sh EXTERNAL_HOST_HANDOFF.md
```
Run everything below from that directory (the repository root). Do not edit scripts to make them pass.

## 4. ⚠ Docker safety — read before step 3
- Compose project name is the global **`ode`**. `03-run-suites.sh` (line 22) and `mongo-init-verify.sh` (line 19) run **`docker compose down -v`**, which **permanently deletes the data volumes of any existing `ode` project** (`mongo-data`, `redis-data` and the HA replica volumes).
- **Check the project name first:** run `echo "COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-<unset>}"; grep -n COMPOSE_PROJECT_NAME .env`. It must be unset or `ode`. A `COMPOSE_PROJECT_NAME` in your shell or in `.env` overrides the project name in the compose file, and `down -v` would then delete the volumes of THAT project instead. If it is set to anything else, STOP and unset it.
- Use a **dedicated/disposable Docker host or VM**. Do not run on a machine with an `ode` deployment you care about.
- Before step 3: `docker ps -a; docker volume ls; docker network ls; docker compose -p ode ls`. If any `ode_*` volume/container holds data you need → **STOP**.
- Guards (do not bypass): step 3 and Mongo init refuse without `ODE_VERIFY_ALLOW_RESET=1`, and refuse unless the images carry label `ode.verification.build=shipped-dockerfile`.
- Step 4 adds iptables rules in `DOCKER-USER` (tagged `ode-partition`); it removes them on exit. If interrupted: `sudo deploy/external-verification/partition-cleanup.sh`. Never run it where real users are served.
- Steps 0, 1, 2, 5, 6 do not remove volumes.

## 5. Exact sequence (stop at the first unexplained failure or safety concern)
**Rules:** (a) If `00-preflight.sh` prints `PREFLIGHT FAILED` / exits non-zero, **STOP** — fix the missing tool/registry/disk/port problem (not the scripts) and re-run step 0; do not continue. This stop is a procedure for you: scripts 01–06 do **not** check that preflight passed, so nothing will stop you mechanically. (b) Run steps in order; never skip ahead. (c) Step 3 is destructive: run it only after §4's inspection **and** explicit authorization from the person who owns the Docker host (record who/when in `REPORT.md`). Without that, mark step 3 and everything that depends on it BLOCKED. (d) Step 4 must run as **root** and changes the host's iptables (`DOCKER-USER`) and briefly disrupts the HA test stack: it needs the same explicit owner authorization; it has no reset flag, so the authorization is the safeguard. (e) `.env` and `deploy/ha/mongo-keyfile` hold generated secrets: never copy them into evidence or archives.
```bash
bash deploy/external-verification/00-preflight.sh                 # new evidence dir; creates .env + deploy/ha/mongo-keyfile only if absent
bash deploy/external-verification/01-build-shipped.sh             # optional: NO_CACHE=1, EXPORT=1
bash deploy/external-verification/02-verify-images.sh
ODE_VERIFY_ALLOW_RESET=1 bash deploy/external-verification/03-run-suites.sh   # DESTRUCTIVE (see §4)
sudo env "PATH=$PATH" "NODE_PATH=$(npm root -g)" bash deploy/external-verification/04-partition.sh   # needs ROOT (iptables); SCENARIOS=…, PARTITION_HOLD_S=25 optional
sudo chown -R "$USER" evidence                                    # step 4 leaves root-owned evidence files
bash deploy/external-verification/05-tls.sh
bash deploy/external-verification/06-trivy.sh
node qa/google-real-verify.js                                     # only with real Google credentials (docs/…/GOOGLE_OAUTH_TESTS.md)
node deploy/external-verification/record.js report                # regenerate results.json + REPORT.md
```
**MongoDB initialization verification is part of step 3**: `03-run-suites.sh` runs `mongo-init-verify.sh` first (HA mongo1–3, fresh init, restart, idempotency, member-down, keyfile auth), then renderer probes, stack smoke, deploy E2E, browser E2E, HA failover, HA resilience, then backend/frontend regression and the frontend build. There is no separate `02-start-stack.sh` or `04-mongo-init-verify.sh`.

### Real Google OAuth (needs you to supply credentials; otherwise it stays UNTESTED)
Requires: a Google Cloud OAuth client of type *Web application* with the SPA origin and `http://localhost:3000` as authorized JavaScript origins; `GOOGLE_CLIENT_ID=<id>` in `.env`, then **rebuild the frontend** (`01-build-shipped.sh`) and restart the stack so the SPA has it; a real Google account (a second one for the replay/tamper cases; an optional second OAuth client for the audience case); the standalone stack running on shipped images (step 3 stops it at the end, so run `02-verify-images.sh` again right before this; it leaves the stack up). Tokens: `POST $API/auth/nonce`, serve `deploy/external-verification/google/get-token.html` on port 3000 and open `http://localhost:3000/get-token.html?client_id=<id>&nonce=<nonce>` in a browser where that address reaches the server (on a remote host: `ssh -L 3000:localhost:3000 <host>`), sign in, and put each token in an environment variable only (never a file). Run:
`API=… ORIGIN=… TOKEN_VALID=… TOKEN_VALID_2=… TOKEN_OTHER_AUD=… TOKEN_EXPIRED=… TOKEN_NO_NONCE=… COMPOSE_FILE="docker-compose.yml:deploy/external-verification/compose.shipped.yml:deploy/docker-compose.smoke.yml" node qa/google-real-verify.js`
Cases without a token are reported UNTESTED. Wrong-issuer and unverified-email cases cannot be produced with real Google and remain UNTESTED here. Do the manual checks in `docs/phase6-external-verification/GOOGLE_OAUTH_TESTS.md`, then discard the tokens.

## 6. Evidence
`evidence/external-verification/<UTC stamp>/` — `logs/`, `results.jsonl`, `results.json`, `REPORT.md`, `images.json` (image tags, IDs, base digests), `cve/` (Trivy version, DB time, JSON/table per image). `evidence/external-verification/CURRENT` points at the active run. `host.txt` (date, `uname`, Docker/Compose/Node versions) is written by step 0; also note the timezone and the host owner's authorization in `REPORT.md`.

## 7. Classification
- **VERIFIED** — the check ran against the shipped images/real target and its output shows every assertion passed (exit 0, 0 failed, 0 skipped counted as pass).
- **FAILED** — it ran and an assertion/exit code failed. Keep the log; classify the cause (environment / harness / deployment / application) before fixing.
- **BLOCKED** — it could not run (registry, network, missing root/trivy/credentials, guard refused). Log the reason.
- **UNTESTED** — no evidence exists. Skips and missing evidence are never VERIFIED.
- **PARTIALLY_VERIFIED** — ran, but with findings (e.g. Trivy critical/high) or a subset of scenarios; list what remains.
Real Google = VERIFIED only with provider-issued tokens and a successful end-to-end flow. TLS = VERIFIED only from `05-tls.sh` against the deployed stack. Partitions = only iptables scenarios from `04-partition.sh`, not container kills. Never state "vulnerability-free" or "production-ready" unless every gate is VERIFIED.

## 8. Returning results
Run from the repository root (`<stamp>` = the run directory name under `evidence/external-verification/`). Scan for the ACTUAL secret values, not just variable names:
```bash
E=evidence/external-verification/<stamp>
grep -v '^#' .env | cut -d= -f2- | awk 'length>=12' | while IFS= read -r v; do grep -rIlF -- "$v" "$E"; done      # must print nothing
grep -rIlF -- "$(head -1 deploy/ha/mongo-keyfile)" "$E"                                                       # must print nothing
grep -rIl -E "BEGIN [A-Z ]*PRIVATE KEY|GOCSPX|ya29\.|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}" "$E"            # must print nothing (Google/JWT tokens, keys)
tar czf ode-external-evidence-<stamp>.tar.gz -C evidence/external-verification <stamp> && sha256sum ode-external-evidence-<stamp>.tar.gz
```
Any hit → do NOT send the tarball: delete or redact the hit, repeat the scan, and tell the recipient what was removed. After the run, treat the generated `.env` secrets as used: delete `.env` and `deploy/ha/mongo-keyfile` (or the whole disposable host). Return: the tarball + its SHA-256, `REPORT.md`, and a list of any file you changed (with reason). Never send `.env`, `deploy/ha/mongo-keyfile`, `deploy/external-verification/tls/certs/`, or tokens. If application source needs a fix, make a new candidate checkpoint — never overwrite WIP-4.
