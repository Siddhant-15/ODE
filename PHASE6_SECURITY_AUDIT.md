# Phase 6 security audit

Scope: code-level audit of authentication, sessions, Socket.IO, CORS/headers/CSP/HSTS/CSRF, rate limiting, PDF renderer, error handling and production configuration, plus the deployed Compose stack. "Verified" below means an automated test or a command in `evidence/phase6/` demonstrated it; everything else is stated as unverified.

## Findings and fixes

| ID | Sev. | Where | Evidence | Fix | Regression test |
|---|---|---|---|---|---|
| S-1 | High | `frontend/src/AuthContext.js`, `backend/src/routes/authRoutes.js` | Session = one 7-day JWT in `localStorage` (readable by any script; XSS = 7-day account takeover), no rotation, no per-session revocation | 15-min access JWT held only in page memory; rotating refresh token in an HttpOnly, path-scoped (`/auth`), SameSite cookie, stored hashed in `sessions`; atomic rotation; reuse detection (late replay deletes the session, its access tokens and live sockets); idle 7 d / absolute 30 d limits; logout (cookie or bearer) ends every session + sockets on all instances; legacy tokens migrate once, `LEGACY_TOKENS=off` ends the window | `backend/test/integration/sessions.test.js` (8), `googleAuth.test.js`, `frontend/src/__tests__/auth.test.js` (6), `qa/browser-deploy.js` |
| S-2 | Medium | `authRoutes.js` | `GOOGLE_NONCE` defaulted to `optional`: a replayed ID token without a nonce was accepted | Default `required` when `NODE_ENV=production`; `off` refused by `config/production.js` | `googleAuth.test.js` (production default) |
| S-3 | Medium | `frontend/nginx.conf` | `curl -I :8080/` returned NO `X-Content-Type-Options`/`X-Frame-Options`/`Referrer-Policy`: nginx does not inherit server-level `add_header` into a location that sets its own (`Cache-Control`) | Headers moved into an include repeated in every such location | `qa/browser-deploy.js` header check, live `curl` |
| S-4 | Medium | SPA | No CSP at all | Strict CSP generated at build time from the API origin: scripts only `'self'` + Google GIS, no `unsafe-inline`/`unsafe-eval` for scripts (`INLINE_RUNTIME_CHUNK=false`), `object-src 'none'`, `frame-ancestors 'self'`, `base-uri 'self'`. `style-src` keeps `'unsafe-inline'` (React/Quill inline style attributes; scripts stay strict) | browser E2E: zero CSP violations in editor, comments, PDF export, websocket |
| S-5 | Low | `server.js` | Helmet sent HSTS on every response, including plain HTTP | HSTS only with `TLS_TERMINATED=1` | `security.test.js` |
| S-6 | Low | `middleware/auth.js` | `jwt.verify` did not pin the algorithm | `algorithms:["HS256"]`; `alg:none` and wrong-secret tokens tested | `sessions.test.js` (legacy/forged) |
| S-7 | Medium (availability) | `deploy/nginx-lb.conf` | `proxy_next_upstream … http_503` + `max_fails` turned a PDF 503 into API-wide 502 | `/export/` location without 503 failover | `qa/deploy-e2e.js` (renderer down) |
| S-8 | Medium | `docker-compose.yml` | The renderer could connect to `backend1/2:3000` (shared network) | `render-proxy` hop; backends not on the render network | in-container reach test, `evidence/phase6/renderer-isolation-run.txt` |
| S-9 | Medium | renderer network | Plain `internal: true` still reached host services via the bridge gateway | `gateway_mode_ipv4=isolated` | renderer probes 16/16 |
| S-10 | Low | `server.js` | Session refresh would have shared the strict sign-in limit (30/15 min/IP): users behind one NAT throttled | separate `refresh` limiter | `security.test.js` |
| S-11 | Medium (availability) | `services/sessions.js` | Two tabs refreshing together look like cookie theft | 10 s grace: 409 + retry, no revocation; frontend uses Web Locks and retries | `sessions.test.js`, `auth.test.js` |

CSRF model: cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) need the custom header `X-ODE-CSRF: 1` (forces a CORS preflight that only allowlisted origins pass) AND an allowlisted `Origin` when one is sent. All other endpoints use the `Authorization` header, which a cross-site form/image cannot set, so they are not CSRF-able. CORS is an explicit allowlist (`CLIENT_ORIGIN`), credentials allowed only for those origins.

## Reviewed, no change needed
Document/ownership authorization (`services/access.js`, `ownership.js`, atomic transfer), Socket.IO handshake (verifies signature, tokenVersion and session; sweeps live sockets every `SOCKET_REVALIDATE_MS`), generic error handler (no stack traces), PDF renderer bearer auth (constant-time, 401 on mismatch), `/metrics` not public via the lb (404) and token-protected when `METRICS_TOKEN` is set, production config refusal (JWT_SECRET, CLIENT_ORIGIN, GOOGLE_NONCE).

## Deployment assumptions (must hold)
* **TLS is NOT configured in the shipped Compose stack** (plain HTTP on 8080/8081). In `NODE_ENV=production` the refresh cookie is `Secure`/`__Secure-` prefixed: browsers only accept it on HTTPS or `localhost`. Terminate TLS in front of the lb (or extend `deploy/nginx-lb.conf`), then set `TLS_TERMINATED=1` (enables HSTS in the API; add HSTS in the TLS proxy for the SPA).
* Web and API must be **same-site** (e.g. `app.example.com` + `api.example.com`) for the default `SameSite=Lax` cookie. Cross-site deployments need `COOKIE_SAMESITE=none` (requires HTTPS) and rely on the CSRF header + Origin check.
* `TRUST_PROXY` must equal the number of trusted hops (Compose: 1; the lb overwrites `X-Forwarded-For`).
* `CLIENT_ORIGIN` must list the public web origin; the SPA's CSP `connect-src` is generated from the API origin compiled into the build.

## Residual risks / not verified
* **Real Google sign-in has NOT been tested** (no credentials). Verified only with locally signed tokens (signature, issuer, audience, expiry, nonce, email_verified, account linking). The GIS browser flow, real certificate rotation and the consent screen are unverified.
* Logout is "sign out everywhere" (no per-device logout).
* Access tokens live up to 15 minutes after a session is revoked only if they carry no `sid` (legacy); tokens with `sid` die at once (session lookup per request, +1 indexed read).
* An XSS can still use the in-memory access token while the page is open (and can call `/auth/refresh` from the page); HttpOnly stops theft of the long-lived secret, not in-page abuse. CSP is the mitigation.
* `style-src 'unsafe-inline'` remains.
* Compose has no TLS, standalone MongoDB/Redis, and no cap_drop on the official mongo/redis/nginx images (unverified there); the shipped Dockerfiles were not built.
* No external penetration test, no dependency-confusion/supply-chain review beyond `npm audit` (see `PHASE6_DEPENDENCY_AUDIT.md`).

## Addendum — verification batch
- S-12 (fixed): Google nonce expiry relied on the TTL sweeper (~60 s granularity); now an explicit 10-minute age check on the atomically consumed nonce. Test in `googleAuth.test.js` (10/10).
- Verified by tests (real mongod/redis, 5 backend instances, `sessions.test.js` 9 incl. parent): no token in local/sessionStorage (frontend auth tests + browser check), HttpOnly/path-scoped/SameSite/`__Secure-` cookie attributes, CSRF header+Origin requirement, atomic rotation with reuse detection and 409 grace for concurrent refresh, logout revoking across instances and closing sockets, alg:none/legacy token handling. Google: nonce required in production, single-use, cross-instance replay rejected, email_verified enforced, unverified email cannot link (googleAuth tests). Google tokens in tests are locally signed; real Google (JWKS fetch, live audience) is UNVERIFIED.
- Remaining gaps: no TLS in Compose (HSTS/Secure cookies depend on a terminating proxy with `TLS_TERMINATED=1`), `style-src 'unsafe-inline'`, legacy bearer tokens accepted until `LEGACY_TOKENS=off`, flaky disasterRecovery test (see RESUME).

## Addendum — resilience batch
Verified on the HA stack (substitute images, `qa/ha-resilience.js` 54/54): a logout performed while one backend was down is refused afterwards by the surviving backend, by the restarted backend (direct check) and for new sockets, because revocation is DB-backed (tokenVersion + sessions); a stale restore-epoch write is refused after full-stack kill/restart; ownership transfer stays atomic; fencing values never decreased across backend loss, component restarts and full-stack stop/kill. Not tested: revocation of an already-open socket on a LIVE instance while Redis is down (documented residual, pub/sub at-most-once), network partitions, TLS.
