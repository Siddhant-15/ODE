# ODE — Complete Project Master Engineering Reference
## Docs / Online Document Editor (ODE)

> **Single-Source-of-Truth Comprehensive Reference**  
> Built directly from verified source code (`backend/`, `frontend/`, `renderer/`, `deploy/`, `qa/`), automated tests, operational runbooks, and Phase 20/21 source audits. Zero AI features exist or are added. Every symbol, line range, API path, configuration variable, database index, and failure mode is tied to real implementation behavior—with explicit markers separating **Verified Implementation**, **Partially Implemented / Pre-Existing Gaps**, and **Unverified in Local Sandbox**.

---

## Table of Contents

- **Part I — Project Foundations & System Blueprint (Chapters 1–6)**
  - Chapter 1: Project Overview and Purpose
  - Chapter 2: Requirements, Constraints and Design Principles
  - Chapter 3: Complete Technology Stack
  - Chapter 4: Technology Selection and Trade-Offs
  - Chapter 5: System Architecture
  - Chapter 6: Complete Repository and Folder Structure
- **Part II — Frontend Internals & API Foundations (Chapters 7–10)**
  - Chapter 7: Frontend Architecture and React Internals
  - Chapter 8: Backend Architecture and Express Middleware
  - Chapter 9: Authentication and Authorization
  - Chapter 10: Document Roles and Permissions
- **Part III — Persistence, Coordination & Real-Time Collaboration (Chapters 11–19)**
  - Chapter 11: MongoDB Models, Schemas and Indexes
  - Chapter 12: Redis Architecture and Usage
  - Chapter 13: Socket.IO Communication
  - Chapter 14: Yjs and CRDT Fundamentals
  - Chapter 15: Real-Time Collaboration Implementation
  - Chapter 16: Update Acknowledgement and Persistence
  - Chapter 17: Materialization and Flush Mechanisms
  - Chapter 18: Distributed Locks and Fencing Tokens
  - Chapter 19: Epochs, Recovery and Document Restoration
- **Part IV — Document Features & Algorithms (Chapters 20–26)**
  - Chapter 20: Comments and Comment Anchors
  - Chapter 21: Sharing and Collaboration Permissions
  - Chapter 22: Document Versions and Revision History
  - Chapter 23: PDF, DOCX and Markdown Export
  - Chapter 24: Frontend State Management
  - Chapter 25: Important APIs and Request Flows
  - Chapter 26: Important Algorithms and Data Structures
- **Part V — Reliability, Security, Operations & Engineering Reference (Chapters 27–38)**
  - Chapter 27: Error Handling and Failure Recovery
  - Chapter 28: Security and Authorization Boundaries
  - Chapter 29: Performance and Optimization
  - Chapter 30: Testing Architecture and Actual Test Coverage
  - Chapter 31: Developer Setup and Environment Configuration
  - Chapter 32: Troubleshooting and Operations
  - Chapter 33: Deployment Architecture and Limitations
  - Chapter 34: Existing Architectural Decisions and Trade-Offs
  - Chapter 35: Known Issues, Limitations and Technical Debt
  - Chapter 36: Future Improvement Opportunities
  - Chapter 37: Complete Glossary of Technical Terms
  - Chapter 38: Interview-Oriented Explanations of Important Engineering Decisions

---

# Part I — Project Foundations & System Blueprint

## Chapter 1 — Project Overview and Purpose

### 1.1 What ODE Is (Beginner Intuition to Production Reality)
**Docs / Online Document Editor (ODE)** is a Google-Docs-style collaborative rich-text editor designed so multiple users can edit the same document simultaneously without losing work, even when browsers disconnect or multiple backend servers run behind a load balancer (`README.md:1-6`).

Imagine two coworkers editing a plain web form that periodically runs `PUT /documents/:id` with the whole document body. If User A fixes Paragraph 1 while User B edits Paragraph 3, whichever auto-save arrives second overwrites the first user's change. Worse, if a server acknowledges `"Saved"` before writing to disk and crashes one millisecond later, keystrokes vanish silently. ODE solves these problems by combining **Yjs CRDT** incremental merges, **MongoDB majority-acknowledged append logs** (`CollabUpdate`), **Redis advisory leases + MongoDB monotonic fencing tokens**, and **version restoration epochs** (`Document.restoreCount`).

### 1.2 Explicit Product Boundary: Zero AI Features
Per `README.md:5` (`"**No AI features.**"`), ODE contains zero LLM APIs, text-generation buttons, or rewrite prompts. Automated Playwright smoke verification (`qa/browser-smoke.js:35,134-135`) explicitly checks that no `✨|Rewrite|Summarize` UI strings exist and that probing `POST /ai/rewrite` returns HTTP `404`.

### 1.3 Core Capabilities End-to-End
- **Authentication & Dashboard**: Google Sign-In (`LoginPage.js`), RAM-only access JWTs + rotating `HttpOnly` refresh cookies (`AuthContext.js`, `sessions.js`), searchable/sortable document library (`DocumentsDashboard.js`), per-user starring, and document duplication (`documentRoutes.js`).
- **Live Co-Editing & Presence**: Rich-text formatting (`Quill 2` + `EditorToolbar.js`), multi-user CRDT convergence (`yQuill.js`, `CollabSession`, `collabService.js`), live cursors (`quill-cursors`), and cluster-wide presence avatars (`collaborationSocket.js`).
- **Comments, History & Recovery**: Text-anchored comment threads that survive concurrent edits (`Y.RelativePosition` in `commentAnchor.js` & `collabService.js`), immutable revision snapshots + word-level diffs + epoch-isolated restore (`versionRoutes.js`), and offline `localStorage` recovery with three-way Operational Transformation (`drafts.js`).
- **Isolated Exports**: One-click export to PDF (isolated Chromium renderer), Word (`.docx`), and Markdown (`.md`) via `exportRoutes.js`.

---

## Chapter 2 — Requirements, Constraints and Design Principles

### 2.1 Functional Requirements (Implemented vs Missing)
1. **Authentication (`authRoutes.js`)**: Google ID-token verification with optional/required single-use nonce replay guard, rotating refresh sessions, and cluster-wide logout revocation.
2. **Document Lifecycle (`documentRoutes.js`)**: List, create, read, rename, star (without mutating `updatedAt`), duplicate (fresh owner + history), and delete (`owner` only).
3. **Collaboration & Permissions (`collaborationSocket.js`, `shareRoutes.js`)**: Real-time edits, viewer/commenter read-only lockouts, instant role propagation, and atomic ownership transfer.
4. **Known Missing Product Scope (`FINAL_PRODUCT_AUDIT.md` §1 Area 8)**: Multi-user Workspace / Organization folders and Team permission groups do **not** exist in the current repository.

### 2.2 Explicit Non-Functional & Resource Caps

| Guard / Constraint | Exact Value | File & Line | Purpose |
|---|---|---|---|
| **Express JSON body limit** | `1mb` | `backend/src/server.js:83` | Prevents memory exhaustion on REST payloads |
| **Socket.IO frame buffer** | `10 * 1024 * 1024` (`10 MB`) | `backend/src/sockets/collaborationSocket.js:43` | Allows embedded base64 images inside deltas |
| **Yjs update payload limit** | `8 * 1024 * 1024` (`8 MB`) | `backend/src/services/collabService.js:31` | Bounds single update storage per document row |
| **Diff computation guard** | `2,000,000` chars / `4000 ms` | `backend/src/services/diffService.js:4-5` | Prevents synchronous CPU DoS during comparisons |
| **Local draft limits** | `30 days` / `20 drafts` / `1 MB` base | `frontend/src/lib/drafts.js:9-14` | Bounds browser `localStorage` consumption |
| **PDF renderer limits** | `PDF_CONCURRENCY=2`, `PDF_QUEUE=6`, `30000 ms`, `12 MB` HTML, `50 MB` PDF | `pdfRenderCore.js:29-31`, `renderer/server.js:13`, `pdfService.js:37` | Isolates heavy Chromium memory and queue pressure |
| **Comment text & title limits** | Title `200` chars (`slice`), Comment `4000` chars (`slice`), Checkpoint `80` chars (`400`) | `documentRoutes.js:12`, `commentRoutes.js:10`, `versionRoutes.js:30` | Normalizes UI and schema bounds |

### 2.3 The Eight Non-Negotiable Architectural Invariants
1. **Auth-Before-Flush**: Verify caller document membership **before** calling `collab.flush(id)` (`documentAccess.js:16-17`) so strangers cannot force distributed locks/flushes.
2. **Durability Before Acknowledgement**: Append `CollabUpdate` with `w: "majority"` (`CollabUpdate.js:23`) and verify `assertHolder(..., "append-commit")` before returning `{ ok: true }` (`collabService.js:276-278`); discard in-memory room on error.
3. **Redis Leases + MongoDB Fencing**: Treat Redis `SET NX PX` as advisory mutual exclusion only; prove durable write authority via monotonic `Document.collabFence` (`fencing.js`).
4. **Epoch Isolation (`restoreCount`)**: Every save carries `epoch`; restores increment `restoreCount` atomically and delete older `CollabUpdate` rows so paused stale clients cannot overwrite restored text.
5. **Embed Slot & Trailing-Newline Alignment**: Backend `indexText()` (`"\uFFFC"`), frontend `indexedText()` (`"\u0000"`), and `seedDelta()` trailing `"\n"` maintain 1:1 index alignment across Quill and `Y.Text`.
6. **RAM-Only Access JWTs**: Access tokens reside in JS memory (`liveToken` in `frontend/src/lib/api.js`), renewed via `HttpOnly` rotating cookie (`/auth/refresh` + `X-ODE-CSRF: 1`).
7. **Imperative Quill Isolation**: `EditorToolbar.js` stays `React.memo()`ized with zero changing props inside an imperative editor container (`TextEditor.js`).
8. **SSRF-Hardened Chromium Rendering**: Production backend strips HTTP images (`[image: url]`), forbids JS execution, and delegates HTML rendering over an `internal: true` Docker network.

---

## Chapter 3 — Complete Technology Stack

![Technology Stack Architecture](docs/master-reference-diagrams/02-tech-stack-architecture.png)

### 3.1 Frontend Stack (`frontend/package.json`)
- **UI Framework**: `react` `^18.3.1`, `react-dom` `^18.3.1`, `react-router-dom` `^7.0.1`
- **Rich Text & Presence**: `quill` `^2.0.3`, `quill-cursors` `^4.1.0`, `quill-delta` `^5.1.0`
- **CRDT & Transport**: `yjs` `^13.6.33`, `socket.io-client` `^4.8.1`, `lucide-react` `^0.468.0`
- **Build & Tooling**: `react-scripts` `5.0.1` (Jest `transformIgnorePatterns: ["/node_modules/(?!(yjs|lib0)/)"]` so ESM Yjs modules compile in Jest), plus nested package overrides (`serialize-javascript`, `nth-check`, `postcss`, `underscore`, `svgo`, `webpack-dev-middleware`, and `sockjs > uuid`).

### 3.2 Backend & Persistence Stack (`backend/package.json`)
- **Runtime & Web**: Node.js `22` (`backend/Dockerfile` `node:22-alpine`), `express` `^5.2.1`, `helmet` `^8.1.0`, `cors` `^2.8.6`, `express-rate-limit` `^8.3.2`, `proxy-addr` `^2.0.7`
- **Authentication**: `google-auth-library` `^10.6.1`, `jsonwebtoken` `^9.0.3`
- **Realtime & Clustering**: `socket.io` `^4.8.3`, `@socket.io/redis-adapter` `^8.3.0`, `yjs` `^13.6.29`
- **Data & Coordination**: `mongoose` `^9.3.0` (MongoDB `7.0`), `redis` `^5.11.0`, `ioredis` `^5.10.1`
- **Exports & Diffs**: `docx` `^9.6.1`, `diff` `^8.0.4`, optional `puppeteer-core` `^25.16.0` (skipped on Docker build via `PUPPETEER_SKIP_DOWNLOAD=1 --omit=optional`)

### 3.3 Isolated Renderer Service (`renderer/package.json`)
- Dedicated Node `http` service (`renderer/server.js`) with a single dependency: `puppeteer-core` `^24.16.0` (`^25.16.0` on backend dev fallback) launching headless Chromium on Alpine/Debian.

---

## Chapter 4 — Technology Selection and Trade-Offs

> **Epistemic Transparency**: Several architectural rationales (Yjs/Quill alignment, Redis + MongoDB fencing, `ioredis` Sentinel support, isolated Chromium rendering, WebSocket-only transport) are explicitly documented inside repository source comments. General ecosystem comparisons (React vs Vue, Express vs Fastify) represent architectural engineering rationale rather than author notes.

1. **Yjs CRDT + Three-Way OT Hybrid (`collabService.js`, `drafts.js`)**: Yjs maps cleanly to Quill Deltas (`Y.Text.applyDelta` / `toDelta`) and merges live concurrent edits mathematically without a central transform server (`yQuill.js:6-10`). Separately, when recovering an offline `localStorage` draft whose base diverges from a modified server document, ODE uses `quill-delta`'s `diff`/`transform` (`rebaseDraft`) because plain snapshots lack live CRDT history.
2. **Redis Leases + MongoDB `collabFence` (`coordination.js:18-21`, `fencing.js:9-17`)**: Source comments explicitly note Redis leases expire under Node GC stalls or Sentinel failovers (`sentinelPremise.test.js`). Pairing fast Redis mutual exclusion with durable MongoDB monotonic tokens avoids Redlock correctness hazards without paying ZooKeeper/etcd operational overhead.
3. **Dual Redis Libraries (`coordination.js`)**: Standard standalone connections use official `redis` (`createClient`), while Sentinel topologies use `ioredis` because `ioredis` provides built-in Sentinel discovery and primary-failover routing.
4. **Isolated `ode-renderer` Service (`renderer/server.js`, `pdfService.js:2-3`)**: Moving Chromium out of the backend container keeps backend images small (`no Chrome binary`), prevents SSRF from reaching MongoDB/Redis secrets, and isolates crash-prone PDF rendering behind `PDF_CONCURRENCY=2`.

---

## Chapter 5 — System Architecture

![System & Deployment Architecture](docs/master-reference-diagrams/01-system-architecture.png)

### 5.1 Multi-Tier Deployment Topology
In HA / multi-instance production (`docker-compose.yml`, `docker-compose.ha.yml`, `deploy/nginx-lb.conf`):
1. **Public Entry (`Nginx LB`)**: Serves static SPA traffic on `:8080` and load-balances API/WebSocket routes (`/documents/`, `/auth/`, `/comments/`, `/export/`, `/socket.io/` — no `/api/` prefix) on `:8081`. Returns `404` for external `/metrics` probes while internal scrapers bypass LB (`deploy/nginx-lb.conf`).
2. **Stateless Backend Tier (`backend1`, `backend2`)**: Read-only `node:22-alpine` containers sharing session state via MongoDB and room events via `@socket.io/redis-adapter`. Note that `/export/` omits `http_503` from `proxy_next_upstream` so transient Chromium queue saturation does not falsely mark healthy backend nodes down.
3. **Durable Data Tier (`MongoDB 7.0 rs0`)**: Replica set holding authoritative documents, append-only `CollabUpdate` rows, immutable `Version` records, `Comment` threads, `User`, `Session`, and `AuthNonce` collections (`w: "majority"`, `readConcern: "majority"`).
4. **Ephemeral Coordination Tier (`Redis 7.2 / 3 Sentinels`)**: Carries Socket.IO pub/sub broadcasts (`@socket.io/redis-adapter`) and `SET ode:lock:<id> NX PX 15000` leases.
5. **Isolated Render Tier (`render-proxy` → `renderer`)**: Lives on an `internal: true` Docker network with zero external egress, zero MongoDB/Redis credentials, and `cap_drop: ALL`.

![Backend Module Dependency Map](docs/master-reference-diagrams/04-module-dependency-map.png)

---

## Chapter 6 — Complete Repository and Folder Structure

| Directory / File | Responsibility |
|---|---|
| `backend/src/server.js` | Express app factory (`createApp`), HTTP + Socket.IO creation (`createHttpServer`), Mongo/Redis boot (`startServer`), and ordered `SIGTERM` shutdown |
| `backend/src/config/` | `db.js` (connection + majority defaults), `origins.js` (CORS allowlist), `production.js` (`productionProblems()` fail-closed boot validation) |
| `backend/src/middleware/` | `auth.js` (`requireAuth`, `verifyToken`, `sessionState`), `documentAccess.js` (`withDocumentAccess`) |
| `backend/src/models/` | Mongoose schemas: `Document.js`, `CollabUpdate.js`, `Version.js`, `Comment.js`, `User.js`, `Session.js`, `AuthNonce.js` |
| `backend/src/routes/` | Express routers mounted at `/auth`, `/documents`, `/comments`, `/export` (`authRoutes`, `documentRoutes`, `shareRoutes`, `versionRoutes`, `commentRoutes`, `exportRoutes`) |
| `backend/src/services/` | Core engines: `collabService.js`, `coordination.js`, `fencing.js`, `lockContext.js`, `access.js`, `ownership.js`, `sessions.js`, `versionService.js`, `diffService.js`, `deltaConverters.js`, `textStats.js`, `pdfService.js`, `pdfRenderCore.js` *(plus unused legacy `presenceService.js`)* |
| `backend/src/sockets/` | `collaborationSocket.js` — WebSocket handshake auth, token buckets, room join/sync/update, cluster presence, periodic role sweep |
| `backend/src/utils/` | `logger.js` (redacted JSON logger), `metrics.js` (Prometheus/JSON telemetry), `tokenBucket.js`, `clientAddress.js` |
| `backend/scripts/` | `migrate-version-index.js` — deterministic duplicate revision repair & unique index creation tool |
| `backend/test/` & `backend/load/` | `13` unit/API suites (`node:test`), `18` MongoDB/Redis cluster integration suites, `e2e-server.js`, chaos/load scripts (`failures.js`, `loadtest.js`) |
| `frontend/src/` | React SPA (`App.js`, `AuthContext.js`, `LoginPage.js`, `DocumentsDashboard.js`, `TextEditor.js`, `ShareModal.js`), `components/`, `hooks/useDocuments.js`, `lib/` (`api.js`, `collabSession.js`, `yQuill.js`, `commentAnchor.js`, `drafts.js`, `rangeHighlight.js`), `styles/` |
| `renderer/` | Standalone PDF microservice (`renderer/server.js`, `renderer/Dockerfile`) |
| `deploy/` & `qa/` | Nginx configs (`nginx-lb.conf`, `nginx-render-proxy.conf`), HA Mongo replica init (`mongo-init.js`), Sentinel configs, Playwright E2E scripts |

---

# Part II — Frontend Internals & API Foundations

## Chapter 7 — Frontend Architecture and React Internals

![Frontend React Component Hierarchy](docs/master-reference-diagrams/03-frontend-component-hierarchy.png)

### 7.1 Routing & Editor Remount Isolation (`frontend/src/App.js`)
`index.js` mounts `<App />`, wrapping `<Router>` inside `<AuthProvider>` and `<ToastProvider>`. Five client routes exist (`App.js:81-108`):
- `/login` → `<LoginPage />`
- `/` → `<PrivateRoute><DocumentsDashboard /></PrivateRoute>`
- `/documents/new` → `<PrivateRoute><NewDocument /></PrivateRoute>` (uses `started.current` ref guard at `App.js:40-49` so React StrictMode double-effects never create two documents)
- `/documents/:id` → `<PrivateRoute><EditorRoute /></PrivateRoute>`
- `*` → `<Navigate to="/" replace />`

Crucially, `EditorRoute` (`App.js:71-74`) returns `<TextEditor key={id} />`. Changing `:id` forces React to unmount the previous editor instance (running `CollabSession.destroy()`, Socket.IO disconnect, and draft/DOM cleanup) and mount a brand-new instance so state never leaks between documents.

### 7.2 Imperative Quill 2 Isolation & Layout Sizing (`TextEditor.js`, `EditorToolbar.js`)
Quill directly mutates DOM elements (building dropdown pickers and editing ranges). To prevent React reconciliation from wiping Quill's DOM mutations:
1. `TextEditor.js` captures `pristineToolbar` HTML before instantiating `new Quill()`, cleans up `ql-*` classes on unmount, and restores pristine markup.
2. `EditorToolbar.js:1-57` is wrapped in `React.memo(EditorToolbar)` with static JSX children and no changing props so React never re-renders the toolbar mid-session.
3. For page rhythm layout (`TextEditor.js:61, 668, 677-678`), `PAGE_HEIGHT = 1056` (`11"` at `96 dpi`) and `GAP = 32` align CSS page breaks under comment `"A4-style page rhythm"` (`line 668`), while viewports narrower than `PAGES_MIN_WIDTH = 880` automatically collapse `effectiveLayout` to `"flow"`.

---

## Chapter 8 — Backend Architecture and Express Middleware

### 8.1 Express 5 Boot & Middleware Pipeline (`backend/src/server.js`)
`createApp()` (`backend/src/server.js:70-162`) wires middleware in strict security order:
1. `trust proxy` (if `TRUST_PROXY` set, supporting numeric hop count or subnet string for accurate client IP resolution via `proxy-addr`).
2. `helmet({ hsts: process.env.TLS_TERMINATED === "1" ? ... : false })` (`line 80`) — skips HSTS over plain HTTP to avoid local lockouts while keeping strict CSP/frame-ancestors defaults.
3. `cors({ origin: allowedOrigins(), credentials: true, methods: [...], allowedHeaders: ["Content-Type", "Authorization", "X-ODE-CSRF"], maxAge: 600 })` (`line 82`).
4. `express.json({ limit: "1mb" })` (`line 83`).
5. Latency/status metrics collector (`lines 85-95` tracking `http_requests_total`, `http_5xx_total`, `authz_denied_total`, `http_rate_limited_total`, `http_request_ms`).
6. Probes (`/health` liveness, `/ready` dependency check inspecting `!state.shuttingDown && mongo === true && redis !== false`, `/metrics` protected optionally by constant-time `METRICS_TOKEN` comparison via `safeEqual` at `lines 66, 118`).
7. Seven rate limiters (`defaultLimits()` at `lines 24-34`: `global` 600/min, `auth` 30/15min skipping `/refresh`, `refresh` 600/15min for shared NATs/tabs, `create` 60/10min, `share` 100/15min, `export` 30/10min, `write` 120/min).
8. **Route Mounting (`lines 142-147`) — Direct Paths, NO `/api/` Prefix**:
   - `/auth` → `authRoutes`
   - `/documents` → `documentRoutes`, `shareRoutes`, `versionRoutes`
   - `/comments` → `commentRoutes`
   - `/export` → `exportRoutes`
9. Catch-all `404` JSON + centralized error handler (`lines 149-159`) converting `413` bodies, `entity.parse.failed` (`400 Invalid JSON`), and unhandled errors (`500` `"Something went wrong"` without stack leakage).

---

## Chapter 9 — Authentication and Authorization

![Application Boot & OAuth Sign-In Sequence](docs/master-reference-diagrams/05-app-initialization-sequence.png)

### 9.1 Google Sign-In & Replay Protection (`LoginPage.js`, `authRoutes.js`)
1. `LoginPage.js:14-68` (`useGoogleButton`) polls up to 10 s (`100` tries) for `window.google.accounts`, requests a single-use nonce via `POST /auth/nonce` (`AuthNonce` SHA-256 stored with TTL), initializes GSI, renders the dark button, and after `1500 ms` sets `state = "blocked"` if `containerRef.current.children.length === 0` (already displaying explicit fallback help for `"unconfigured"`, `"failed"`, and `"blocked"` states at `LoginPage.js:104-128`).
2. `POST /auth/google` (`authRoutes.js:31-98`) fails closed with HTTP **`503`** (`line 35`) if `GOOGLE_CLIENT_ID` is unset (`verifyIdToken` skips audience checks if omitted!). It verifies the token, atomically consumes the `AuthNonce` (`findOneAndDelete` enforcing `10 min` hard age alongside Mongo TTL at `lines 53-55`), requires `email_verified === true`, links/creates the `User`, and calls `sessions.create(user, req, res)`.

![HttpOnly Refresh Rotation & Theft Detection](docs/master-reference-diagrams/12-session-security-flow.png)

### 9.2 Dual-Token Session Architecture (`sessions.js`, `AuthContext.js`, `api.js`)
- **Access JWT (`15 min`)**: Returned in JSON body (`ACCESS_TOKEN_SECONDS = 900`) and held strictly in JavaScript RAM (`liveToken` in `frontend/src/lib/api.js`), never in `localStorage` (note: `qa/browser-smoke.js:14` injects `ode_auth` into `localStorage` only because `e2e-server.js` tests pre-seeded tokens without Google Sign-In). Includes `{ userId, email, tv: tokenVersion, sid }`.
- **Refresh Secret (`7 day` idle / `30 day` cap)**: Delivered in an `HttpOnly`, `Path=/auth`, `SameSite` cookie (`__Secure-ode_rt` in production or `COOKIE_SECURE=1`; `ode_rt` locally). Note: `productionProblems()` (`backend/src/config/production.js:14`) fails closed unless **`TLS_TERMINATED=1`** is set whenever `COOKIE_SAMESITE=none`, while `sessions.js:16` automatically sets the `Secure` attribute when `sameSite() === "none"`.
- **Multi-Tab Serialization & Theft Detection**:
  - Browser tabs share a cookie jar and serialize refreshes via `navigator.locks.request("ode-refresh", fn)` (`frontend/src/AuthContext.js:19`).
  - Backend `sessions.rotate()` (`sessions.js:47-67`) atomically matches `{ _id: sid, refreshHash }` and shifts old hash into `prevHash` while writing a new `refreshHash`. If a concurrent request hits `prevHash` within `REFRESH_GRACE_MS` (`10,000 ms`), the server answers `409 { retry: true }` (`authRoutes.js:116`, client waits `800 ms` and retries). Outside the `10 s` grace window, replay is treated as cookie theft: `Session.findOneAndDelete`, cookie cleared, `io.endUserSessions(userId)` closes sockets cluster-wide, and `401` is returned.
- **Request Auth (`auth.js:25-54`)**: Every HTTP `requireAuth` and Socket handshake (`collaborationSocket.js:82`) checks `sessionState(decoded)`, verifying both `User.tokenVersion` match and live `Session` existence (`503` fail-closed if MongoDB errors).

```js
// backend/src/middleware/auth.js:25-34
async function sessionState(decoded) {
  const [u, live] = await Promise.all([
    User.findById(decoded.userId).select("tokenVersion"),
    decoded.sid ? Session.exists({ _id: decoded.sid, userId: decoded.userId }) : Promise.resolve(true),
  ])
  if (!u) return "gone"
  if (!live) return "ended"
  if (!decoded.sid && process.env.LEGACY_TOKENS === "off") return "ended"
  return (decoded.tv || 0) === (u.tokenVersion || 0) ? "ok" : "ended"
}
```

- **Verified Test Coverage**: `backend/test/integration/sessions.test.js` (`9/9` historical pass covering rotation, grace race vs replay theft), `backend/test/integration/googleAuth.test.js` (`10/10` stubbed verification), `backend/test/security.test.js:89` (dedicated `/auth/refresh` limit on shared NAT), and `frontend/src/__tests__/auth.test.js`.

---

## Chapter 10 — Document Roles and Permissions

### 10.1 The Four-Role Matrix (`access.js`, `commentRoutes.js`, `shareRoutes.js`)

| Role | Read / Export | Comment / Reply / Resolve | Edit Live Text / Save / Restore | Manage Sharing / Delete Doc | Delete Any Comment |
|---|---|---|---|---|---|
| **`owner`** | Yes | Yes | Yes | Yes | Yes |
| **`editor`** | Yes | Yes | Yes | No | Own only (`commentRoutes.js:192`) |
| **`commenter`** | Yes | Yes | No | No | Own only |
| **`viewer`** | Yes | No | No | No | No (`403`) |
| **Stranger** | `404` | `404` (`commentRoutes`) | `404` / `join-document` denied | `404` (`documentRoutes`, `GET /:id/share`, `transfer-ownership`) / `403` (`POST/PATCH/DELETE share`) | `404` |

### 10.2 `getDocumentAccess()` & Auth-Before-Flush (`access.js`, `documentAccess.js`)
1. `getDocumentAccess(documentId, userId, projection)` (`access.js:13-32`) rejects non-ObjectId inputs synchronously (`{ doc: null, role: null }`), fetches the document with optional light projection, checks `doc.owner` first, then `doc.collaborators`.
2. `withDocumentAccess(need)` (`documentAccess.js:11-44`):
   - **Pass 1 (`line 16`)**: Calls `getDocumentAccess(id, userId, "owner collaborators")` — skipping heavy `content`.
   - **Flush (`line 17`)**: Runs `await collab.flush(id)` **strictly if** `first.doc && first.role` (authorized member). An uninvited stranger stops short with zero locks acquired and zero database writes triggered.
   - **Pass 2 (`line 18`)**: Re-fetches full `Document` so `req.doc.content` holds newly flushed edits.
   - **Response (`lines 20-34`)**: Missing/unauthorized member returns `404 Document not found` (stealth existence protection); insufficient capability for a known member returns `403`.

```js
// backend/src/middleware/documentAccess.js:14-22
const id = req.params.id || req.params.documentId
const first = await getDocumentAccess(id, req.user.userId, "owner collaborators")
if (first.doc && first.role) await collab.flush(id)
const { doc, role } = first.doc && first.role ? await getDocumentAccess(id, req.user.userId) : first
if (!doc || !role) return res.status(404).json({ message: "Document not found" })
```

- **Verified Test Coverage**: `backend/test/hardening5d.test.js:36` (`"authorization happens BEFORE any flush work: a stranger cannot trigger flushes on someone else's document"`), `backend/test/api.test.js:68-85` (`stranger -> 404`, `viewer -> 200` on GET, `403` on comments), and `backend/test/roles.test.js:35-80`.

---

# Part III — Persistence, Coordination & Real-Time Collaboration

## Chapter 11 — MongoDB Models, Schemas and Indexes

MongoDB (`config/db.js`, Mongoose 9) is ODE's **sole durable source of truth**. Every collection holds either committed document state, immutable audit logs, or live sessions.

### 11.1 `Document` Schema (`backend/src/models/Document.js:3-59`)
`DocumentSchema` defines **12 schema fields** (plus `createdAt`/`updatedAt` from `{ timestamps: true }`):
1. `title` (`String`, default `"Untitled Document"`)
2. `content` (`Object` — Quill Delta JSON `{ ops: [...] }`, treated as a lazily materialized view of `CollabUpdate`)
3. `owner` (`ObjectId` ref `"User"`)
4. `collaborators` (`[{ userId: ObjectId ref "User", role: "viewer" | "editor" | "commenter" }]` — note: `"owner"` is stored exclusively on `doc.owner`, never inside `collaborators`)
5. `version` (`Number`, default `1` — atomically `$inc`'d when allocating revision numbers)
6. `restoreCount` (`Number`, default `0` — acts as the active collaboration **epoch**)
7. `collabMaterializedSeq` (`Number`, default `0` — highest `CollabUpdate.seq` already folded into `content`)
8. `collabFence` (`Number`, default `0` — durable monotonic fencing token incremented on every Redis lock acquisition)
9. `collabHeadSeq` (`Number`, default `0` — highest log position claimed by a fence holder in the current epoch)
10. `starredBy` (`[ObjectId]` ref `"User"` — stripped by `clientView()` before responses)
11. `snippet` (`String`, default `""` — denormalized plain-text preview for the dashboard)
12. `wordCount` (`Number`, default `0`)

### 11.2 `CollabUpdate` Append Log (`backend/src/models/CollabUpdate.js:13-29`)
- Fields: `documentId`, `epoch` (equals `Document.restoreCount`), `update` (`Buffer` containing binary Yjs update), `seq` (`Number`). Written with `{ writeConcern: { w: "majority" }, timestamps: { createdAt: true, updatedAt: false } }`.
- **Indexes**:
  - Query scan index: `{ documentId: 1, epoch: 1, _id: 1 }` (`line 26`).
  - **Fence / Sequence Unique Index (`line 27`)**: `{ documentId: 1, epoch: 1, seq: 1 }` with `{ unique: true, partialFilterExpression: { seq: { $type: "number" } } }`. The partial filter excludes legacy pre-sequence rows (`seq` absent) so they do not collide as duplicate `null`s while guaranteeing two split-brain instances can never both commit `seq = N` in the same `(documentId, epoch)`.

### 11.3 `Version`, `Comment`, `Session`, `User`, and `AuthNonce`
- **`Version` (`Version.js:11-41`)**: All 10 data fields (`documentId`, `content`, `editedBy`, `versionNumber`, `kind`: `"auto"|"checkpoint"|"restore"`, `name`, `restoredFrom`, `originalVersionNumber`, `wordCount`, `charCount`) carry `immutable: true`. Enforces unique index `{ documentId: 1, versionNumber: 1 }`.
- **`Comment` (`Comment.js:3-52`)**: Holds `documentId`, `userId`, `text`, legacy `position: { index, length }`, Yjs `anchor: { start, end, epoch }`, `quote` (`maxlength: 400`), `resolved`/`resolvedBy`/`resolvedAt`, and `replies: [{ userId: { ref: "User" }, text, createdAt }]` (note comment on line 40: adding `ref: "User"` was critical for `populate("replies.userId")` on real MongoDB).
- **`Session` (`Session.js:1-19`)**: String `_id` (`sid`), `userId`, `refreshHash`, `prevHash`, `rotatedAt`, `expiresAt` (`index: { expires: 0 }` Mongo idle TTL), `absoluteExpiresAt` (`30 day` hard cap).
- **`AuthNonce`**: `_id = sha256(nonce)` with TTL index; deleted atomically via `findOneAndDelete`.

---

## Chapter 12 — Redis Architecture and Usage

### 12.1 Two Isolated Roles (`backend/src/services/coordination.js`, `backend/src/server.js`)
Think of Redis as an **office intercom + meeting-room sign-out clipboard**:
1. **Cluster Pub/Sub Adapter (`pub` + `sub` clients)**: Connects via `@socket.io/redis-adapter` so `io.to(docId).emit(...)`, `io.in(docId).fetchSockets()`, and cluster-wide `serverSideEmitWithAck()` span multiple Node processes (`backend1`, `backend2`).
2. **Distributed Document Leases (`lock` client)**: Runs Lua atomic `RELEASE` and `RENEW` scripts against `ode:lock:<documentId>` (`LOCK_TTL_MS = 15000`, `LOCK_WAIT_MS = 10000` acquire loop deadline in JS — **never** Redis synchronous `WAIT` replication).

> **Important Distinction**: ODE keeps `redis.lock` separate from `redis.pub`/`sub` so Socket.IO subscriber mode never interferes with Lua lease scripts (`coordination.js:32`), and uses official `redis` (`createClient`) for standalone mode vs `ioredis` (`new Redis`) for Sentinel HA discovery (`resolveConfig` at `lines 139-160`).

### 12.2 Fail-Closed Outage Behavior
If `REDIS_URL` or `REDIS_SENTINELS` is omitted, ODE runs cleanly in `"single-instance"` mode using only its in-process `local` Map Promise queue (`coordination.js:114`). If Redis **is** configured and becomes unreachable (or Sentinel aborts failover with `-failover-abort-no-good-slave`), `withLock` **fails closed** instead of silently downgrading to unlocked execution—protecting cluster invariants (`coordination.js:23,111`). When `redis.sub` emits `"ready"` after a disconnect, `backend/src/server.js:208-211` triggers `io.resyncLocalClients()` to recover any at-most-once pub/sub messages dropped during the outage.

---

## Chapter 13 — Socket.IO Communication

### 13.1 Handshake Auth & Per-Socket Token Buckets (`backend/src/sockets/collaborationSocket.js`)
1. **Connection Rate Guard (`lines 57-71`)**: Per-IP `TokenBucket` (`SOCKET_CONNECT_BURST = 60`, `SOCKET_CONNECT_PER_SEC = 2`, capped Map size `5000`).
2. **JWT + Session Verification (`lines 74-99`)**: Verifies `socket.handshake.auth.token` AND calls `sessionState(payload)` against MongoDB (`fail closed` on DB error). Creates per-socket `buckets` (`update`: burst `200`, `60/s`; `cursor`: burst `60`, `30/s`; `sync`: burst `60`, `10/s`) in a closure Map **outside `socket.data`** (`lines 48-51`) because non-JSON objects in `socket.data` break cross-instance `fetchSockets()` serialization!

### 13.2 Key Socket Events & Live Presence
- **`join-document`**: Re-checks `getDocumentAccess`, leaves previous room, loads `User` name/avatar, joins room `documentId`, broadcasts presence (`broadcastPresence`), and replies `{ ok: true, role, restoreCount }`.
- **`yjs-sync`**: Validates room join & `sync` rate bucket, re-checks DB role (evicting if revoked), delegates to `collab.sync(documentId, epoch, stateVector)`.
- **`yjs-update`**: Validates room join, `update` rate bucket, **fresh DB `getDocumentAccess` check on every single update** (`line 337`), emits `"role-changed"` if shifted, enforces `canEdit(role)`, requires numeric `epoch`, calls `collab.applyClientUpdate`, and relays only when `res.relay` is true.
- **`broadcastPresence(documentId)` (`lines 102-113`)**: Calls `await io.in(documentId).fetchSockets()` across all backend instances and emits `"users-present"`. *(Note: `backend/src/services/presenceService.js` exists in the repository as **unused legacy code** with zero imports anywhere in `backend/`, `frontend/`, or `qa/`.)*
- **Cluster Control (`lines 181-256`)**: `io.revalidateDocument()`, `io.closeDocument()`, and `io.endUserSessions()` act locally and fan out via `io.serverSideEmitWithAck()`, backed by a `30 s` defense-in-depth `SOCKET_REVALIDATE_MS` sweep.

---

## Chapter 14 — Yjs and CRDT Fundamentals

### 14.1 Intuition: Why CRDTs Beat Timestamp Overwrites
A **Conflict-free Replicated Data Type (CRDT)** lets any number of browsers edit text concurrently—even while disconnected—and merge their changes in any arrival order to **bite-for-bite identical** final document states. Each character inserted in a Yjs `Y.Text` carries a unique logical identity (`(clientID, clock)`), rather than a mutable array index `position = 12`.

- **Idempotency & Commutativity**: Applying the same binary Yjs update twice is a harmless no-op (`pendingStructs` / `changed === false`), and applying Update A then B yields the exact same `Y.Text` as B then A.
- **State Vectors**: `Y.encodeStateVector(ydoc)` summarizes `"the highest logical clock I have seen from each clientID"`. Sending this tiny summary lets the receiver compute `Y.encodeStateAsUpdate(theirDoc, myStateVector)`—producing only the exact missing bytes.

---

## Chapter 15 — Real-Time Collaboration Implementation

![Live Collaborative Edit Pipeline](docs/master-reference-diagrams/06-realtime-collab-pipeline.png)

### 15.1 Loop-Free Quill Binding (`frontend/src/lib/yQuill.js:12-53`)
Two observers run inside `bindQuill(quill, ytext)`:
- `quill.on("text-change")` ignores `applying || source === "silent"` and runs `ydoc.transact(() => ytext.applyDelta(delta.ops), BINDING)`.
- `ytext.observe(onY)` ignores `transaction.origin === BINDING` and applies remote changes with `applying = true` via `quill.updateContents({ ops: event.delta }, "api")`.

### 15.2 `CollabSession` Protocol Engine (`frontend/src/lib/collabSession.js:27-283`)
Constructor initializes exact runtime state (`lines 29-51, 68, 95-103`):
`socket`, `documentId`, `h` (handlers), `epoch`, `role`, `synced`, `inflight`, `needsPush`, `outbox`, `batchTimer`, `retryTimer`, `retryIndex`, `idleWaiters`, `destroyed`, `firstSyncDone`, `generation`, `antiEntropyMs` (`30000` default), `resyncTimer`, `_newDoc()` (creating `ydoc` and `_onLocal`), and `aeTimer` (when `antiEntropyMs > 0`). ES6 getters expose `ytext` and `canEdit` (`lines 84-89`), while `blocked` is set during `start()`/`_send()`/`sync()`.

![CollabSession Client State Machine](docs/master-reference-diagrams/11-state-machine.png)

Three anti-entropy guards ensure missed Redis pub/sub relays never leave peers diverged:
1. `socket.on("collab-resync")` (`_resyncSoon()` `150 ms` debounce)
2. Gap detection (`ydoc.store.pendingStructs || ydoc.store.pendingDs` at `line 57`)
3. Background `aeTimer` calling `sync()` when visible, idle, and connected (`lines 68-71`)

### 15.3 Server Rooms (`backend/src/services/collabService.js:35-116`)
`rooms` (`Map<docId, room>`) caches `{ documentId, epoch, ydoc, ytext, rows, seq, dirty, userId, timer }`. `loadRoom()` either runs `catchUp(existing)` (`seq > room.seq`) to pull updates committed by peer backend instances, or rebuilds `Y.Doc` from `CollabUpdate` ordered by `{ seq: 1, _id: 1 }`. When zero rows exist for an epoch (legacy doc or freshly restored epoch), `loadRoom()` calls `seedDelta(doc.content)` (ensuring trailing `"\n"`), inserts `seq = 1` under `"seed-claim"`, and sets `collabMaterializedSeq: 1`.

---

## Chapter 16 — Update Acknowledgement and Persistence

### 16.1 Acknowledgement-Before-Saved Invariant (`collabService.js:235-326`)
Inside `applyClientUpdate(documentId, epoch, bytes, userId)` under `withLock`:
1. Validates size (`<= 8 MB`), loads room (`loadRoom`), checks `epoch === room.epoch` (else `{ ok: false, code: "stale", restoreCount }`).
2. Applies update onto `room.ydoc` while listening for `"update"` events (`changed`).
3. **Duplicate Fast Path (`lines 265-270`)**: If `!changed && !pendingStructs && !pendingDs`, proves ownership (`assertHolder(..., "ack-duplicate")`) and returns `{ ok: true, relay: false, duplicate: true }` without appending duplicate DB rows.
4. **Fenced Commit Sequence (`lines 272-296`)**:
   - Checks `if (lock && lock.lost)` fast-exit optimization.
   - `await fencing.assertHolder(documentId, epoch, seq, "append-claim", { durable: false })` (`w: 1` instant check).
   - `row = await CollabUpdate.create({ documentId, epoch, seq, update: buf })` (`w: "majority"`).
   - `await fencing.assertHolder(documentId, epoch, seq, "append-commit")` (`w: "majority"` proof that lock & epoch survived through insert).
5. **Failure & `keptRow` Subtlety (`lines 279-295`)**: On any exception, **`discardRoom(documentId)` runs immediately** so server RAM never runs ahead of MongoDB. If `CollabUpdate.create` succeeded (`row !== null`) before `append-commit` threw `FENCE_LOST`, `discardDeadEpochRow()` checks if `restoreCount` moved:
   - Dead epoch → deletes orphan `row` (`keptRow = false`).
   - Current epoch → keeps idempotent row (`keptRow = true`), **relays it to peers** (`{ relay: true }`), and **still refuses the ACK** (`{ ok: false, code: "persist" }`) so the sender retries safely.

```js
// backend/src/services/collabService.js:275-282,295
if (lock && lock.lost) throw Object.assign(new Error("lock lost"), { code: "LOCK_LOST" })
await fencing.assertHolder(documentId, epoch, seq, "append-claim", { durable: false })
row = await CollabUpdate.create({ documentId, epoch, seq, update: buf })
await fencing.assertHolder(documentId, epoch, seq, "append-commit")
// catch (err): discardRoom(documentId) -> discardDeadEpochRow()
return { ok: false, code: "persist", error: "The server could not store this change", ...(keptRow ? { relay: true } : {}) }
```

- **Verified Test Coverage**: `backend/test/collab.test.js`, `backend/test/socket.test.js:116-172` (viewer rejection, spoofed room refusal, mid-session eviction), `backend/test/integration/fencing.test.js` (`5/5` historical), and `backend/test/integration/cluster.test.js` (`18/18` historical).

---

## Chapter 17 — Materialization and Flush Mechanisms

![CollabUpdate Log, Materialization & Compaction](docs/master-reference-diagrams/16-persistence-and-materialization.png)

1. **Lazy Debounced Materialization (`scheduleMaterialize`, `collabService.js:149-158`)**: After committing `CollabUpdate`, sets `room.dirty = true` and schedules `materialize(room)` after `COLLAB_MATERIALIZE_MS` (`1000 ms` default). `materialize()` catches up peer writes, checks `collabMaterializedSeq < room.seq`, writes `{ content, snippet, wordCount, collabMaterializedSeq: room.seq }` via conditional `fencing.guardedUpdate`, and invokes `autoSnapshot(..., "autosave")`.
2. **Synchronous On-Demand Flush (`flush`, `flushInner`, `flushFor`, `lines 332-365`)**:
   - `flushInner(id)` checks the highest `CollabUpdate.seq` against `doc.collabMaterializedSeq`; if behind (`or room.dirty`), loads and materializes immediately.
   - `flushFor(documentIds)` in `documentRoutes.js:42` scopes flushing exclusively to locally active rooms belonging to the calling user (preventing an O(all cluster rooms) DoS fixed during B3 verification).
3. **Log Compaction (`compactLocked`, `lines 161-184`)**: Triggered every `COLLAB_COMPACT_EVERY` (`100`) rows or when the last cluster client disconnects (`release(..., { clusterEmpty: true })`). Merges rows via `Y.mergeUpdates`, writes a new row at `seq = previousSeq + 1` guarded by `"compact-claim"` / `"compact-commit"`, deletes merged old rows, and advances `collabMaterializedSeq` cleanly. Crashes mid-compaction leave harmless redundant idempotent rows.

---

## Chapter 18 — Distributed Locks and Fencing Tokens

![Distributed Lock & Two-Layer Fencing Flow](docs/master-reference-diagrams/07-fencing-and-lock-flow.png)

### 18.1 Why Redis Leases Alone Fail
Redis `SET ode:lock:<docId> <token> NX PX 15000` provides common-case mutual exclusion (`coordination.js:52`), renewed every `ttl / 3` (`~5 s`) and released via compare-and-delete Lua (`RELEASE`). However, a Node process frozen by GC or swap can wake up *after* its 15 s lease expired while another backend acquired the lock—or a Redis Sentinel failover losing an un-replicated lease key can hand out a second lease (`test/integration/sentinelPremise.test.js`).

### 18.2 Four Defense Layers (`coordination.js`, `lockContext.js`, `fencing.js`)
1. **In-Process Queue (`local` Map, `coordination.js:110-122`)**: Serializes concurrent coroutines on the same document inside one Node instance without spamming Redis.
2. **Redis Lease (`withRemote`, `lines 60-108`)**: Acquires random 16-byte token, failing after `LOCK_WAIT_MS = 10000` with `LockTimeoutError` (`"LOCK_TIMEOUT"`).
3. **Monotonic MongoDB Fencing (`fencing.acquire`, `fencing.js:36-44`)**: Immediately `$inc collabFence: 1` (`w: "majority"`) inside MongoDB, stored inside `AsyncLocalStorage` `Map<docId, { lost, fence, enforced }>` via `lockContext.run()` (`lockContext.js:15-24`, cloning parent Map entries so nested multi-doc locks preserve outer fences).
4. **Conditional Writes + Unique Index (`assertHolder`, `guardedUpdate`, `CollabUpdate` index)**: Every DB write checks `{ collabFence: myFence, restoreCount: epochFilter(epoch) }` AND `{ documentId, epoch, seq }` uniqueness rejects duplicate writes at the database layer. Any `matchedCount !== 1` throws `FenceLostError` (`code: "FENCE_LOST"`), caught cleanly by `collabService` (`{ ok: false, code: "persist" }`) or `versionRoutes` (`HTTP 409`).

```js
// backend/src/services/fencing.js:72-84
async function assertHolder(documentId, epoch, seq, what, { durable = true } = {}) {
  const lock = holder(documentId, what)
  if (!lock || !lock.enforced) return
  const r = await Document.updateOne(
    { _id: documentId, collabFence: lock.fence == null ? -1 : lock.fence, restoreCount: epochFilter(epoch) },
    { $max: { collabHeadSeq: seq || 0 } },
    { timestamps: false, writeConcern: durable ? WRITE_CONCERN : { w: 1 } }
  )
  if (r.matchedCount !== 1) throw lost(documentId, what, { epoch, seq })
}
```

- **Verified Test Coverage**: `backend/test/integration/fencing.test.js`, `sentinelPremise.test.js`, `sentinelFailover.test.js`, `coordination.test.js`, and `listFlush.test.js:23` (`histograms.lock_wait_ms.count`).

---

## Chapter 19 — Epochs, Recovery and Document Restoration

![Version Restore & Collaboration Epoch Sequence](docs/master-reference-diagrams/10-version-restore-epoch-flow.png)

### 19.1 Collaboration Epochs (`restoreCount`)
Restoring Version 3 cannot merge with live edits from Version 10—CRDTs always merge additions, so merging old updates would resurrect deleted future text. Instead, `POST /documents/:id/versions/:n/restore` (`versionRoutes.js:154-221`):
1. Acquires `withLock(id)`, calls `collab.flushLocked(id)`, optionally checks `expectedRestoreCount` (`409` on mismatch), claims `"restore-claim"`, and saves `"pre-restore"` `autoSnapshot`.
2. Atomically executes `fencing.guardedUpdate` updating `{ content, snippet, wordCount, $inc: { restoreCount: 1 } }` (creating Epoch `N + 1`). **Note**: `restore` itself does **not** touch `collabMaterializedSeq` or `collabHeadSeq`; `collabService.startEpochLocked(docId, newEpoch)` deletes `< newEpoch` `CollabUpdate` rows (`line 375`), and the first `loadRoom()` in the new epoch (`collabService.js:98-107`) seeds `seq = 1` and updates `collabMaterializedSeq: 1` (`$max collabHeadSeq: 1`).
3. Emits `"document-restored"` to all connected rooms so clients stash any un-pushed draft and call `session.reset(newEpoch)` (bumping `generation`, clearing `outbox`, rebuilding `Y.Doc`).

![Offline Sync & Draft Recovery Flow](docs/master-reference-diagrams/08-offline-sync-and-recovery.png)

### 19.2 Offline Draft Classification & Three-Way OT Rebasing (`drafts.js:16-133`)
`TextEditor.js` throttles snapshots (`DRAFT_THROTTLE_MS = 400`) to `localStorage` under `ode_draft_v1:<docId>` with order-independent FNV-1a fingerprint `hashContent` (`lines 80-93`) and optional `baseContent` (`< 1,000,000` chars). On document reopen, `classifyDraft(draft, server)` (`lines 106-118`) picks one of four paths:
- `"none"` / `"identical"` → clears draft immediately.
- `"recover"` (matching epoch and unchanged server `baseHash` / `updatedAt`) → offers non-destructive restore in `RecoveryDialog`.
- `"stale"` (another user edited or restored while offline) → `rebaseDraft(Delta, baseOps, draftOps, currentOps)` (`lines 128-133`) computes `mine = base.diff(draft)`, `theirs = base.diff(current)`, and transforms `theirs.transform(mine, true)` so the user's offline changes apply cleanly atop everyone else's newer text without clobbering them.

```js
// frontend/src/lib/drafts.js:128-133
export function rebaseDraft(Delta, baseOps, draftOps, currentOps) {
  const base = new Delta(baseOps)
  const mine = base.diff(new Delta(draftOps))
  const theirs = base.diff(new Delta(currentOps))
  return theirs.transform(mine, true)
}
```

- **Verified Test Coverage**: `frontend/src/__tests__/drafts.test.js`, `backend/test/versions.test.js:102-114`, and `backend/test/integration/disasterRecovery.test.js`.

---

# Part IV — Document Features & Algorithms

## Chapter 20 — Comments and Comment Anchors

![Comment Anchor & Epoch Re-Anchoring Lifecycle](docs/master-reference-diagrams/09-comment-anchor-lifecycle.png)

### 20.1 Yjs Relative Positions & Left/Right Boundary Bias (`commentAnchor.js:16-48`)
Storing integer character offsets (`index = 40, length = 12`) fails immediately once a collaborator types earlier in the paragraph. ODE instead captures **Yjs Relative Positions** (`makeAnchor` at `commentAnchor.js:16-22`):
- `start`: `Y.createRelativePositionFromTypeIndex(ytext, index, 0)` (`assoc = 0` — binds to the character *at* `index`, so typing *before* the highlighted phrase pushes the highlight forward cleanly rather than stretching it).
- `end`: `Y.createRelativePositionFromTypeIndex(ytext, index + length, -1)` (`assoc = -1` — binds inside the last character of the selection, so typing inside extends it while typing *after* leaves it outside).

### 20.2 Backend Embed Index Space Nuance (`"\uFFFC"` vs `"\u0000"`)
Non-string embeds (images `{ insert: { image: ... } }`) occupy **exactly 1 index slot** in Quill and `Y.Text`, whereas `ytext.toString()` skips embeds and shifts offsets.
- **Backend** (`collabService.js:450-453` `indexText`, `textStats.js:2`): Replaces every non-string embed with **`"\uFFFC"`** (`OBJECT REPLACEMENT CHARACTER`).
- **Frontend** (`rangeHighlight.js:10-15` `indexedText`): Replaces every non-string embed with **`"\u0000"`**, while `TextEditor.js:825` captures browser quotes with `q.getText(...)`. Because both substitutions occupy exact length `1`, character indices align across Quill and `Y.Text`.

### 20.3 Comment Routes, Silent Truncation & Orphan Re-Anchoring (`commentRoutes.js:10-204`)
- **Validation & Legacy Truncation**: `commentRoutes.js:10-14` defines `MAX_COMMENT = 4000` and trims + `.slice(0, MAX_COMMENT)` silently in `cleanText()` (returning `400` only if empty). `POST /comments` validates non-client-forged `userId`, verifies `validRelative(start/end)`, and rejects epoch mismatches (`sent.epoch !== epoch`) with HTTP `409`.
- **Loading & Post-Restore Re-Anchoring (`GET /comments/:documentId`, `lines 117-153` & `collabService.js:492-526`)**:
  - Current epoch → resolves relative positions live; marks `orphaned: true` if `end <= start` (selected text deleted) while keeping `quote` visible.
  - Prior epoch (post-restore) → `findQuote(indexText, c.quote, stored.index)` locates the closest surviving match and queues an automatic `anchor` upgrade in MongoDB.
  - Highlights render non-destructively via the browser **CSS Custom Highlight API** (`CSS.highlights` in `rangeHighlight.js`).

```js
// frontend/src/lib/commentAnchor.js:16-22
export function makeAnchor(ytext, epoch, index, length) {
  return {
    start: toB64(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(ytext, index, 0))),
    end: toB64(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(ytext, index + length, -1))),
    epoch,
  }
}
```

- **Verified Test Coverage**: `backend/test/anchors.test.js:55-160` (concurrent insert tracking, partial/full deletion orphaning, post-restore quote relocation), `backend/test/commentsWorkflow.test.js:40-117`, `backend/test/integration/commentAnchors.test.js`, `commentThreads.test.js`, `frontend/src/__tests__/anchor.test.js`, and `commentThreads.test.js`.

---

## Chapter 21 — Sharing and Collaboration Permissions

### 21.1 Routes & Ownership Transfer Distinction (`shareRoutes.js:25-199`, `ownership.js:8-28`)
- `GET /:id/share`: Owner only (non-owners get `404`). Populates `owner` and `collaborators.userId` (`name`, `email`, `avatar`).
- `POST /:id/share`: Validates non-empty email, strictly whitelists optional `role` against `["viewer", "commenter", "editor"]` (defaulting omitted role to `"editor"` and returning `400` on unrecognized roles like `"admin"`), saves, and calls `revalidate(req, doc._id)`.
- **Ownership Transfer (`PATCH` vs `POST` Distinction)**:
  1. `PATCH /documents/:id/share/:userId` (`shareRoutes.js:103-137`, invoked by `ShareModal.js:80`): Accepts `"viewer" | "commenter" | "editor" | "owner"`, **requires** `userId` to already appear in `doc.collaborators` (`404 Collaborator not found`), and delegates `role === "owner"` to `transferOwnership()`.
  2. `POST /documents/:id/transfer-ownership` (`shareRoutes.js:139-167`): Checks only `User.findById(target)` (`comment: // The recipient must be an existing user (a collaborator or not)`), allowing transfers to any existing registered `User`. Non-collaborators probing receive `404`; existing non-owner collaborators receive `403`.
- **Atomic Swap Pipeline (`ownership.js:11-27`)**: Issues one `Document.findOneAndUpdate({ _id: documentId, owner: from }, ...)` aggregation pipeline with `w: "majority"` that sets `owner: to`, filters both `to` and `from` out of `collaborators`, and appends `{ userId: from, role: "editor" }`—returning `409` on concurrent races without losing concurrent shares.

```js
// backend/src/services/ownership.js:11-26
return Document.findOneAndUpdate(
  { _id: documentId, owner: from },
  [{ $set: {
    owner: to,
    collaborators: {
      $concatArrays: [
        { $filter: { input: { $ifNull: ["$collaborators", []] }, cond: { $and: [{ $ne: ["$$this.userId", to] }, { $ne: ["$$this.userId", from] }] } } },
        [{ userId: from, role: "editor" }],
      ],
    },
  } }],
  { new: true, updatePipeline: true, writeConcern: { w: "majority" } }
)
```

- **Verified Test Coverage**: `backend/test/roles.test.js:66-80` and `backend/test/integration/ownershipTransfer.test.js` (`6/6` historical).

### 21.2 Live Session Eviction & Demotion (`collaborationSocket.js:137-164, 233-237`, `TextEditor.js`)
`revalidate(req, docId)` triggers `io.revalidateDocument(docId)` across all backend replicas via `serverSideEmitWithAck("ode:revalidate")`:
- **Removed collaborator (`!role`)**: Emits `"access-revoked"`, calls `leaveCurrentDocument(socket, "revoked")`; `TextEditor.js:504` invokes `goHome()` (error toast + immediate redirect to `/`).
- **Role changed (`role !== socket.data.role`)**: Emits `"role-changed"`; `TextEditor.js:495-502` switches Quill (`quill.disable()` if non-editor) and updates `session.role`. *(Note: neither `"role-changed"` nor `onForbidden` triggers an automatic DOM reload if a user typed locally while offline right before losing edit permission.)*

---

## Chapter 22 — Document Versions and Revision History

![Immutable Version History Lifecycle](docs/master-reference-diagrams/18-version-history-lifecycle.png)

### 22.1 Snapshot Policy & Atomic Allocation (`versionService.js:21-88`)
1. Five triggers (`kind`): `"autosave"` (respecting `VERSION_MIN_INTERVAL_MS = 5 min` cooldown), `"session-end"` (last cluster user leaves, no cooldown), `"pre-restore"` (before restore overwrites live content), `"checkpoint"` (user-named `<= 80` chars under `withLock`), and `"restore"`. Blank or unchanged documents never create automatic snapshots (`isBlank`, `sameContent`).
2. `createVersion()` allocates `versionNumber` safely via `Document.findOneAndUpdate({ _id }, { $inc: { version: 1 } }, { returnDocument: "after", timestamps: false })` (`versionNumber = doc.version - 1`), backed by unique index `{ documentId: 1, versionNumber: 1 }` (`Version.js:41`).
3. Legacy duplicates created before atomic allocation are repaired safely via `backend/scripts/migrate-version-index.js` (`--apply --renumber`, recording `originalVersionNumber` and `versionmigrationlog` for lossless `--rollback`).

### 22.2 Cursor Pagination & Guarded Diffs (`versionRoutes.js:57-120`, `diffService.js`)
- `GET /:id/versions`: Uses cursor `?before=<versionNumber>` + `limit` (`default 30, max 100`), strips `content` (`-content`), returns `{ versions, hasMore }`.
- `GET /:id/versions/:n/compare`: Compares revision `n` against `?to=current` or `?to=<m>` via `diffDeltas()` (`diffService.js` caps `MAX_COMBINED_CHARS = 2,000,000` and `TIMEOUT_MS = 4000`, answering `413` on `DiffTooLargeError`).

---

## Chapter 23 — PDF, DOCX and Markdown Export

![PDF Export & Multi-Layer Renderer Isolation](docs/master-reference-diagrams/17-pdf-export-isolation.png)

### 23.1 Export Routes & Delta Converters (`exportRoutes.js`, `deltaConverters.js`)
All three export endpoints (`GET /export/:id/pdf`, `/docx`, `/markdown`) use `[requireAuth, withDocumentAccess("read")]`, guaranteeing edits flushed within the last millisecond appear in the downloaded file (`attach()` sets `Content-Disposition` UTF-8 filename via `safeFilename()`).
- **Markdown**: `deltaToMarkdown()` handles headings, inline attributes, ordered/bullet/task lists, links (`javascript:` blocked), and embeds.
- **DOCX**: Built in-process via `"docx"` (`Packer.toBuffer`), mapping lines to `Paragraph`/`TextRun` nodes cleanly.

### 23.2 Four-Layer Isolated PDF Pipeline (`pdfService.js`, `pdfRenderCore.js`, `renderer/server.js`)
1. `pdfService.buildHtml(doc)` converts content via `deltaToHtml`, replaces external HTTP(S) image URLs with `<span class="embed">[image: url]</span>` (preventing SSRF while permitting inline `data:` URIs), and injects `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'" />`.
2. In container deployments (`PDF_RENDERER_URL` set), `renderRemote(html)` `POST`s `text/html` over Nginx `render-proxy` (`:3100`) to `renderer/server.js` using `Bearer` `PDF_RENDERER_TOKEN` (`redirect: "error"`), validating HTTP `200`, `application/pdf`, `%PDF-` magic header, and `<= 50 MB` response size (`pdfService.js:41-61`).
3. `renderer/server.js` verifies token via `crypto.timingSafeEqual` over SHA-256 digests (`line 15`), enforces `text/html` (`415`) and `<= 12 MB` (`413`), and invokes `pdfRenderCore.renderHtml`.
4. `pdfRenderCore.js` enforces FIFO concurrency semaphore (`PDF_CONCURRENCY=2`, `PDF_QUEUE=6`, else `503 BUSY`), race timeout (`PDF_TIMEOUT_MS=30000` + `SIGKILL`), optional Linux empty network namespace (`unshare -n` under `PDF_NETNS=auto|require`), `--host-resolver-rules=MAP * ~NOTFOUND --proxy-server=http://127.0.0.1:9`, `setJavaScriptEnabled(false)`, and Puppeteer request interception blocking everything except `data:`/`about:blank` before `page.pdf({ format: "A4", ... })`.

```js
// backend/src/services/pdfRenderCore.js:62-68
const page = await browser.newPage()
await page.setJavaScriptEnabled(false)
await page.setRequestInterception(true)
page.on("request", (req) => { const u = req.url(); if (u.startsWith("data:") || u === "about:blank") req.continue(); else req.abort("blockedbyclient") })
await page.setContent(html, { waitUntil: "load" })
const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" } })
```

- **Verified Test Coverage**: `backend/test/converters.test.js:15-42` (**5/5 executed & passing in this sandbox**), `backend/test/pdfExport.test.js:66-200` (SSRF, script block, netns isolation), `backend/test/rendererService.test.js:17-39` (bearer auth, `415`, `413`, untrusted response validation).

---

## Chapter 24 — Frontend State Management

| State Slice | Storage Location | Source Module(s) | Ownership & Synchronization Rule |
|---|---|---|---|
| **Access JWT (`15 min`)** | JS Module Memory (`liveToken`) | `AuthContext.js`, `lib/api.js` | Never in `localStorage`; rotated via `POST /auth/refresh` at 80% lifetime (`>= 5000 ms`) under `navigator.locks("ode-refresh")` |
| **Dashboard Filters / Layout** | React State + `localStorage("ode_view")` | `DocumentsDashboard.js`, `DocumentsDashboard.module.css`, `hooks/useDocuments.js` | Holds `filter` (`"all"|"owned"|"shared"|"starred"`), `counts`, `userIdOf(user)`, `query`, `sort` |
| **Live CRDT & Network State** | `CollabSession` Class Instance | `lib/collabSession.js` | Encapsulates `ydoc`, `outbox`, `inflight`, `generation`, `epoch`, `role`; surfaces coarse `saveState` (`saved`/`dirty`/`saving`/`error`) to React |
| **Quill Editor & Imperative Refs** | Uncontrolled DOM + React Refs | `TextEditor.js`, `EditorToolbar.js` | `editableRef`, `sessionRef`, `bindingRef`, `quillRef`, `baseContentRef` allow long-lived callbacks & `beforeunload` synchronous truth |
| **Offline Draft Backup** | `localStorage` (`ode_draft_v1:<id>`) | `lib/drafts.js` | Pruned (`MAX_DRAFTS = 20`, `30 days`); cleared only when `onIdle` confirms server persistence |

---

## Chapter 25 — Important APIs and Request Flows

![Document Creation, Loading & Auth-Before-Flush](docs/master-reference-diagrams/15-document-creation-and-loading.png)

### 25.1 REST Endpoint Inventory (All Mounted Directly Without `/api/`)
- **Probes**: `GET /health`, `GET /ready`, `GET /metrics` (`?format=prometheus` or JSON)
- **Auth (`/auth`)**: `POST /auth/nonce`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/logout`
- **Documents (`/documents`)**: `GET /documents` (calls `flushFor`), `POST /documents`, `GET /documents/:id`, `PATCH /documents/:id` / `PUT /documents/:id` (title rename, owner-only `404` on non-owner), `DELETE /documents/:id` (`owner`-only + `collab.drop` + `io.closeDocument`), `PUT /documents/:id/star` (`{ timestamps: false }`), `POST /documents/:id/duplicate`
- **Sharing (`/documents`)**: `GET /:id/share`, `POST /:id/share`, `PATCH /:id/share/:userId`, `POST /:id/transfer-ownership`, `DELETE /:id/share/:userId`
- **Versions (`/documents`)**: `GET /:id/versions`, `GET /:id/versions/:n`, `GET /:id/versions/:n/compare`, `POST /:id/versions`, `POST /:id/versions/:n/restore`
- **Comments (`/comments`)**: `POST /comments`, `GET /comments/:documentId`, `POST /comments/:id/reply`, `PATCH /comments/:id/resolve`, `DELETE /comments/:id`
- **Export (`/export`)**: `GET /export/:id/pdf`, `GET /export/:id/docx`, `GET /export/:id/markdown`

---

## Chapter 26 — Important Algorithms and Data Structures

1. **Order-Independent Canonical FNV-1a Hashing (`drafts.js:80-93`)**: Recursively sorts JSON object keys (`canonical`) before hashing with 32-bit FNV-1a (`0x811c9dc5`, prime `0x01000193`) so attribute key ordering differences (`{ bold: true, italic: true }` vs `{ italic: true, bold: true }`) do not trigger false `"stale"` recovery warnings.
2. **Three-Way Quill Delta OT (`drafts.js:128-133`)**: `theirs.transform(mine, true)` shifts offline insertions/deletions around concurrent server edits deterministically.
3. **Token-Bucket Rate Limiter (`backend/src/utils/tokenBucket.js`)**: Computes elapsed token refill lazily on `take()`, returning `0` if permitted or exact `retryAfterMs` wait when exhausted—requiring zero background `setInterval` timers.
4. **Closest-Hint Quote Search (`collabService.js:471-482`)**: Scans occurrences of `quote` in `indexText` selecting `Math.abs(i - hint)` minimum so duplicate phrases across a document re-anchor nearest to the original comment offset.

---

## Chapter 27 — Error Handling and Failure Recovery

![Production & Development Debugging Decision Tree](docs/master-reference-diagrams/14-debugging-decision-tree.png)

1. **HTTP Fail-Closed Paths**: Unverified DB sessions → `503` (`auth.js:50`); unset `GOOGLE_CLIENT_ID` → `503` (`authRoutes.js:35`); saturated renderer → `503` + `Retry-After: 5`; malformed JSON → `400`; unhandled exceptions → `500` `"Something went wrong"` (`server.js:158`).
2. **Socket Transport & Reconnect Recovery (`TextEditor.js:458-487`, `collabSession.js`)**:
   - `retryLater()` handles `"io server disconnect"` and `!socket.active` connect refusals where Socket.IO stops auto-retrying.
   - `generation` counter increments on `disconnected()` and `reset(epoch)` so late ACKs from dead connections or pre-restore epochs are silently ignored (`if (gen !== this.generation || this.destroyed) return`).
   - Unacknowledged updates remain inside the client `Y.Doc` (`needsPush = true`) and push cleanly via idempotent `sync()` (`Y.encodeStateAsUpdate(ydoc, serverSV)`) once reconnected.

---

## Chapter 28 — Security and Authorization Boundaries

1. **Startup Fail-Closed Config (`backend/src/config/production.js:4-17`)**: `NODE_ENV=production` refuses startup if `JWT_SECRET` `< 32` chars or in `PLACEHOLDERS`, `CLIENT_ORIGIN` missing or `"*"`, `GOOGLE_NONCE === "off"`, or `COOKIE_SAMESITE=none` lacks **`TLS_TERMINATED=1`** (missing `GOOGLE_CLIENT_ID` warns/surfaces `503` at runtime).
2. **CSRF Defense (`sessions.js:72-77`)**: Cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) require custom header `X-ODE-CSRF: 1` (forcing CORS preflight checks) AND an allowlisted `Origin` when sent.
3. **Structured Log Redaction (`logger.js:9-24`)**: `SENSITIVE` regex (`/token|password|secret|authorization|cookie|content|data|update|delta|ops|text|credential|email/i`) strips matching keys completely (`continue` — never emitted) and truncates strings > 200 chars.
4. **Nginx Security Headers & CSP (`frontend/nginx.conf`, `frontend/scripts/gen-csp.js`)**: Because Nginx drops inherited `add_header` directives inside child `location` blocks, `security-headers.inc` is explicitly re-included in both `/` (`no-cache`) and `/static/` (`expires 1y; Cache-Control "public, immutable"`), pairing `Cross-Origin-Opener-Policy: same-origin-allow-popups` (required for Google OAuth popup `postMessage`) and `referrerPolicy: no-referrer` on avatar fetches (`Avatar.js`).

---

## Chapter 29 — Performance and Optimization

1. **Write-Amplification Control**: Clients batch rapid keystrokes (`BATCH_MS = 30`), servers append compact deltas without rewriting the full `Document` JSON (`COLLAB_MATERIALIZE_MS = 1000` debounce), and compact rows lazily every `100` updates (`COLLAB_COMPACT_EVERY`).
2. **Scoped Dashboard Reads (`documentRoutes.js:41-46`)**: `GET /documents` queries IDs once, calls `collab.flushFor(ids)` strictly on the caller's active rooms, and projects `-content` when returning the list.
3. **Non-Mutating UI Highlighting (`rangeHighlight.js`)**: `CSS.highlights` paints comment & search spans in the browser compositor without mutating Quill's Delta/Y.Text history.
4. **Backpressure & Event-Loop Monitoring**: Bounded renderer concurrency (`2` active, `6` queued), load harness tracking load-generator lag (`genLagMs` in `backend/load/lib.js:80-81`) alongside server Event-Loop Delay histograms (`eld-hook.js` → `$ODE_ELD_FILE.<pid>`).

---

# Part V — Reliability, Security, Operations & Engineering Reference

## Chapter 30 — Testing Architecture and Actual Test Coverage

![Testing & Quality Engineering Pyramid](docs/master-reference-diagrams/13-testing-pyramid.png)

### 30.1 Four-Tier Test Strategy
1. **Frontend Unit & Component (`frontend/src/__tests__/`, `7` Jest + Testing Library files)**: `anchor.test.js`, `auth.test.js`, `collab.test.js`, `commentThreads.test.js`, `drafts.test.js`, `share.test.js`, `ui.test.js`. Uses `FakeQuill` + `jsdom` + mocked `fetch`/`socket` (`transformIgnorePatterns` compiles `yjs` and `lib0`).
2. **Backend In-Process Unit & HTTP/WS (`backend/test/*.test.js`, `13` Node test files)**: `anchors.test.js`, `api.test.js`, `collab.test.js`, `commentsWorkflow.test.js`, `converters.test.js`, `dashboard.test.js`, `hardening5d.test.js`, `observability.test.js`, `pdfExport.test.js`, `rendererService.test.js`, `roles.test.js`, `security.test.js`, `socket.test.js`, `versions.test.js` (`13` test suites excluding helper `e2e-server.js`). Drives real Express + Socket.IO + Yjs against in-memory `helpers/fakeModels.js`.
3. **Real MongoDB + Redis Cluster Integration (`backend/test/integration/*.test.js`, `18` files)**: Exercises real `mongod` replica sets (`rs0`), standalone Redis, and 3-Sentinel HA failovers across `cluster`, `fencing`, `sentinelFailover`, `sentinelPremise`, `sessions`, `ownershipTransfer`, `versionIndex`, `commentThreads`, `listFlush`, and `disasterRecovery`. Requires external binaries; local runs skip when unconfigured, whereas CI fails on any skipped test (`.github/workflows/ci.yml:27,54`).
4. **Playwright Browser Smokes & Fault Injection (`qa/*.js`, `backend/load/failures.js`)**: `browser-smoke.js` (`e2e-server.js` single-process), `browser-smoke-cluster.js` (2 real backends + Redis + Mongo), `browser-comments.js`, `stack-smoke.js` (routing strictly through Nginx LB and polling `/metrics`), and 12 real-process fault/chaos scenarios in `backend/load/failures.js`.

### 30.2 Honest Environment Execution Separation

| Suite Group | Status in Current Session Sandbox | Baseline Historical Result (`FINAL_PRODUCT_AUDIT.md`) |
|---|---|---|
| `backend/test/converters.test.js` | **Verified (`5 pass, 0 fail, 0 skipped`)** — purely in-process | `5/5` |
| `backend/test/hardening5d.test.js` & `frontend/` Jest | **Blocked by macOS Sandbox** (`ERROR: SecItemCopyMatching failed -50` on loopback `.listen(0)` / Jest launch) | `124` backend unit pass, `61` frontend unit pass |
| Remaining `12` Backend Unit & `18` Integration Suites | **Not Verified Here** (require loopback TCP ports, `mongod`, `redis-server`, `poppler-utils`) | All `18` integration suites pass on Linux/macOS host |
| Real Google OAuth, Containers, `iptables` Partitions, Trivy | **Not Verified Anywhere** (`FINAL_PRODUCT_AUDIT.md` §6) | External infrastructure gaps remain untested |

---

## Chapter 31 — Developer Setup and Environment Configuration

### 31.1 Local Setup Sequence (`README.md`)
1. Copy `backend/.env.example` → `backend/.env` (`MONGO_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `CLIENT_ORIGIN=http://localhost:3001`) and `frontend/.env.example` → `frontend/.env` (`REACT_APP_GOOGLE_CLIENT_ID`, `REACT_APP_API_BASE_URL=http://localhost:3000`).
2. Start backend (`cd backend && npm install && npm start` → `:3000`). Note `puppeteer-core` skips Chromium download by default unless `PDF_RENDERER_URL` is unset and local Chrome is pointed via `PUPPETEER_EXECUTABLE_PATH` / `CHROME_BIN`.
3. Start frontend on port `3001` (`PORT=3001 npm start`) to match `CLIENT_ORIGIN` and avoid colliding with backend `:3000`.
4. Alternatively, run the credential-free dev browser harness (`npm run build` in `frontend/`, then `node backend/test/e2e-server.js`), seeding `Ada Lovelace` (owner), `Grace Hopper` (editor), and `Alan Turing` (viewer) across `:3000` (API/WS), `:3001` (SPA), and `:3002` (fault-injection `/block`, `/unblock`, `/restart`).

### 31.2 Common Local Setup Traps
- **Unclickable / Missing Sign-In Button**: Verify `REACT_APP_GOOGLE_CLIENT_ID` is defined in `frontend/.env` (react-scripts embeds env vars at start/build time), `http://localhost:3001` is listed under Authorized JavaScript Origins in Google Cloud Console, and AdBlockers/Brave Shields are disabled (`LoginPage.js:52-62,104-128`).

---

## Chapter 32 — Troubleshooting and Operations

1. **Startup Crash (`Refusing to start in production`)**: Inspect stderr from `backend/src/config/production.js` — common culprits are placeholder/short `JWT_SECRET`, wildcard `*` `CLIENT_ORIGIN`, `GOOGLE_NONCE=off`, or `COOKIE_SAMESITE=none` without `TLS_TERMINATED=1`.
2. **`GET /ready` Returns `503`**: Check JSON payload fields (`shuttingDown`, `mongo`, `redis`, `coordination`).
   - `mongo: "down"`: Verify replica set primary (`rs.status()` requires majority `2 of 3`).
   - `redis: "down"`: Check Sentinel quorum and inspect Sentinel logs for `-failover-abort-no-good-slave` (`RUNBOOKS.md` §4 — happens when replicas were unreachable longer than allowed; ODE stays safely fail-closed until the old primary recovers).
3. **`version.unique_index_missing` Startup Log**: Legacy duplicate `versionNumber` rows block `VersionSchema.index({ documentId: 1, versionNumber: 1 }, { unique: true })`. Run `cd backend && node scripts/migrate-version-index.js --apply --renumber`.
4. **Mongo Keyfile Permissions (`chmod 400`)**: Bare-metal `mongod --keyFile` deployments refuse startup if keyfiles are group/world-readable; in contrast, `docker-compose.ha.yml:20` copies `/ha/mongo-keyfile` to `/data/keyfile` and enforces `chmod 400` inside container startup.
5. **Graceful Drain Order (`backend/src/server.js:215-240`)**: `SIGTERM` sets `state.shuttingDown = true` (`/ready` flips `503`), calls `io.disconnectSockets(true)` so clients reconnect elsewhere quickly, flushes dirty rooms (`collab.flushAll()`), closes HTTP, drains `coordination`, and disconnects Mongoose inside `SHUTDOWN_TIMEOUT_MS` (`15 s`, under Compose `stop_grace_period: 20s`).
6. **Observability Without PII**: `/metrics` reports static counters (`collab_active_rooms`, `socket_connections`, `collab_fence_conflicts_total`, `http_5xx_total`) and histograms (`histograms.lock_wait_ms`, `http_request_ms`). Zero dynamic document IDs or user emails ever enter metric names.

---

## Chapter 33 — Deployment Architecture and Limitations

- **Compose Topologies**: `docker-compose.yml` defines standard reverse-proxied multi-backend + standalone Mongo/Redis + isolated `renderer`; `docker-compose.ha.yml` upgrades to a 3-node Mongo replica set (`rs0`) and 3-node Redis + 3-Sentinel HA quorum (`2 of 3` majority).
- **Nginx Configuration (`deploy/nginx-lb.conf`, `frontend/nginx.conf`)**: Exposes static SPA on `:8080`, API/WS on `:8081`, denies `/metrics`, omits `http_503` on `/export/` upstreams, and repeats `security-headers.inc` in child `location` blocks so Nginx `add_header` inheritance loss never strips security headers.
- **Explicit Production Readiness Caveat (`FINAL_PRODUCT_AUDIT.md` §6)**: Containerized HA Docker Compose, real Linux `iptables` network splits, real TLS termination, Trivy vulnerability scans, real Google OAuth consent flows, and ARM64 vs x86_64 Docker builds remain **UNVERIFIED externally**.

---

## Chapter 34 — Existing Architectural Decisions and Trade-Offs

| ADR | Chosen Design | Alternatives Considered | Why ODE Chose This Trade-Off |
|---|---|---|---|
| **ADR-001** | Yjs CRDT (`collabService.js`) + 3-Way Delta OT (`drafts.js`) | Full custom OT server, or plain LWW `PUT` | Native Delta compatibility, lockless browser merges live, deterministic offline draft rebase on diverged bases |
| **ADR-002** | Append-only `CollabUpdate` + lazy `1000 ms` `Document.content` materialization | Immediate full-body MongoDB writes per keystroke | Reduces DB payload churn while guaranteeing `w:"majority"` durability before ACK and strong consistency via `collab.flush()` |
| **ADR-003** | Redis leases + MongoDB monotonic `collabFence` + partial unique `{documentId, epoch, seq}` | Redis locks alone, or ZooKeeper/etcd cluster | Prevents split-brain writes during GC stalls/Redis failover without introducing another consensus store |
| **ADR-004** | Numeric `restoreCount` collaboration epochs | Merging restored history into live CRDT stream | Prevents paused/offline clients from resurrecting deleted post-restore edits after rollback |
| **ADR-005** | `Auth-before-flush` (`documentAccess.js:16-18`) + `404` for strangers | `403` on unknown IDs, or loading whole doc in middleware | Eliminates document-existence enumeration and blocks stranger DoS amplification against distributed locks |
| **ADR-006** | RAM-only Access JWT (`liveToken`) + rotated `HttpOnly` cookie with `10 s` grace | LocalStorage JWTs (XSS vulnerable) or stateless long JWTs (unrevocable) | Mitigates token theft via rotation + `prevHash` detection while surviving normal multi-tab refresh races |
| **ADR-007** | Isolated `ode-renderer` container + `unshare -n` + CSP + request abort | In-backend Puppeteer or HTML-to-canvas/wkhtmltopdf | Eliminates SSRF access to backend secrets/MongoDB/Redis and bounds Chromium memory blasts |

---

## Chapter 35 — Known Issues, Limitations and Technical Debt

*(Every item below is directly observed in repository code or verified audits.)*

1. **Unused `presenceService.js`**: `backend/src/services/presenceService.js` has zero runtime imports; live presence runs solely through `broadcastPresence()` (`collaborationSocket.js:102-113`).
2. **Silent Comment Length Truncation (`commentRoutes.js:10-14`)**: `cleanText()` silently slices comments/replies beyond `MAX_COMMENT = 4000` characters rather than rejecting oversized text with `400`.
3. **No Auto DOM Reload on Live Demotion (`TextEditor.js:447-450, 495-502`)**: When `onForbidden` or `"role-changed"` fires for a demoted editor who typed unacknowledged edits, `quill.disable()` locks further editing without automatically re-fetching `GET /documents/:id` to purge rejected optimistic text from the screen.
4. **Yellow Comment Background Legacy Overlap (`FINAL_PRODUCT_AUDIT.md` §5)**: Yellow formatting highlights persist after thread resolution, and deletion cleanup behavior on legacy formatting was flagged untested; commenting requires non-editable UI omission (cannot edit existing comments; no "leave document" button for collaborators).
5. **Visual Page Height vs Export Format Difference**: Editor layout rhythm sets `PAGE_HEIGHT = 1056` px (`11"` US Letter height at 96 dpi under comment `"A4-style page rhythm"` at `TextEditor.js:668, 677`), while PDF export renders `format: "A4"` (`pdfRenderCore.js:67`).
6. **16 MB MongoDB BSON Ceiling on Inline Images**: Quill embeds images up to `2.5 MB` (`TextEditor.js`) as base64 data URIs inside `Document.content`, `Version.content`, and `CollabUpdate`; large image-heavy documents approach MongoDB's 16 MB BSON limit cleanly only if external object storage (e.g., S3) is added later.
7. **Browser Harness Token Injection (`qa/browser-smoke.js:14`)**: Sets `ode_auth` in `localStorage` purely to drive `e2e-server.js` pre-seeded users; real browser sessions keep access JWTs exclusively in JS memory (`liveToken`).
8. **Missing Workspace / Team Feature & External Verifications**: No team/organization hierarchy exists (`FINAL_PRODUCT_AUDIT.md` §1.8), and containerized Docker/OAuth/TLS/Trivy infrastructure remains unverified in external environments (§6).

---

## Chapter 36 — Future Improvement Opportunities

1. **BroadcastPresence Timeout & Failure Metric**: Add explicit bounded timeout/counter (`collab_presence_fetch_failures_total`) around `io.in(documentId).fetchSockets()` in `collaborationSocket.js:102-113` while removing dead `presenceService.js`.
2. **Explicit Comment Length Validation + Character Counter**: Replace silent `MAX_COMMENT = 4000` slicing in `commentRoutes.js:12-15` with HTTP `400` validation and mirror the remaining count in `SidePanel.js`.
3. **Configurable PDF Page Orientation (`?orientation=landscape`)**: Extend `GET /export/:id/pdf` and `renderer/server.js` via validated query parameter while keeping `text/html` POST contract intact.
4. **Safe Server Resync Option on Demotion**: Re-sync read-only editors with `sync()` / `GET /documents/:id` after `"role-changed"` if local `Quill` holds rejected un-acked text.
5. **External Media Storage (S3/Object Store)**: Replace inline base64 data URIs with presigned uploads + safe internal proxy allowlisting for PDF export without violating network isolation.

---

## Chapter 37 — Complete Glossary of Technical Terms

| Term | Exact Meaning in ODE |
|---|---|
| **`append-claim` / `append-commit`** | Two `fencing.assertHolder()` checks (`w: 1` pre-insert claim and `w: "majority"` post-insert commit) wrapping `CollabUpdate.create` (`collabService.js:276-278`) |
| **`AuthNonce`** | MongoDB single-use SHA-256 nonce collection consumed atomically via `findOneAndDelete` during Google Sign-In (`authRoutes.js:25,53`) |
| **`auth-before-flush`** | `withDocumentAccess` invariant running `getDocumentAccess(id, userId, "owner collaborators")` before `collab.flush(id)` (`documentAccess.js:16-17`) |
| **`collabFence`** | Monotonically incrementing integer on `Document` proving durable write authority across backend crashes/failovers (`fencing.js:36-44`) |
| **`collabHeadSeq`** | Highest `CollabUpdate.seq` claimed by a fence holder in the current epoch (`Document.js:51`) |
| **`collabMaterializedSeq`** | Highest `CollabUpdate.seq` already folded into `Document.content` (`Document.js:45`) |
| **`CollabSession`** | Frontend protocol engine managing Yjs `Y.Doc`, 30 ms `outbox` batching, generation IDs, retries, and anti-entropy sync (`collabSession.js:27`) |
| **`CollabUpdate`** | Append-only MongoDB collection storing binary Yjs updates per `(documentId, epoch, seq)` (`CollabUpdate.js`) |
| **`epoch` (`restoreCount`)** | Monotonic revision counter isolating collaborative sessions before and after document version restores |
| **`FENCE_LOST`** | Exception thrown by `fencing.js` when `collabFence` or `restoreCount` fails conditional update (`collabService.js` returns `code: "persist"`; `versionRoutes.js` returns `409`) |
| **`indexedText` vs `indexText`** | Embed-slot-preserving text serializers mapping non-string embeds to length-1 characters (`"\u0000"` in frontend `rangeHighlight.js:13`, `"\uFFFC"` in backend `collabService.js:450`) |
| **`keptRow`** | Rare case where `CollabUpdate.create` committed before `append-commit` failed in the current epoch: relayed to peers (`relay: true`) while refusing sender ACK (`code: "persist"`) (`collabService.js:281-295`) |
| **`lockContext`** | Node `AsyncLocalStorage` holding `Map<docId, { lost, fence, enforced }>` across async calls (`lockContext.js:15-24`) |
| **`rebaseDraft`** | Three-way Quill Delta Operational Transformation (`theirs.transform(mine, true)`) merging diverged offline drafts (`drafts.js:128-133`) |
| **`Y.RelativePosition`** | Yjs character-anchored pointer keeping comment highlights aligned across concurrent insertions/deletions (`commentAnchor.js:16-34`) |

---

## Chapter 38 — Interview-Oriented Explanations of Important Engineering Decisions

### 38.1 Project Explanations at Three Depths
- **30-Second Overview**: *"ODE is a Google-Docs-style collaborative rich-text editor built on React 18, Quill 2, Express 5, Socket.IO, Yjs CRDTs, MongoDB, and Redis—strictly AI-free. Every live keystroke is persisted to MongoDB with majority write concern under Redis leases and monotonic MongoDB fencing tokens before acknowledgement, while restores increment collaboration epochs and PDF exports run in a network-isolated Chromium microservice."*
- **2-Minute Architecture Pitch**: *"Live edits flow from Quill 2 through `yQuill` into `CollabSession`, which batches updates every 30 ms over Socket.IO. Backends never trust in-memory RAM or Redis leases alone: Redis (`SET NX PX`) provides common-case mutual exclusion across stateless replicas synced via `@socket.io/redis-adapter`, while `fencing.js` takes a monotonic `collabFence` counter in MongoDB (`w: "majority"`) and wraps every append in claim/commit guards plus a partial unique index `{ documentId, epoch, seq }`. Reads flush pending deltas lazily on demand—strictly after verifying document access so strangers cannot trigger locks—and auth relies on RAM-only 15-minute JWTs paired with rotating `HttpOnly` cookies featuring replay theft detection and a 10-second multi-tab race grace window."*
- **Deep Technical Defense Points**:
  1. **Why CRDT + OT Instead of One Alone**: Live sessions maintain Yjs causal item IDs (`Y.Doc` / `Y.RelativePosition`) so concurrent edits and comments converge without a central lock per keystroke. Offline `localStorage` drafts store plain Delta snapshots after tab closure without full Yjs histories, so three-way `Delta.diff` + `transform` cleanly rebases diverged offline edits on reopen.
  2. **Why Acknowledge Only After Durable Majority Write (`collabService.js:276-296`)**: Acknowledging immediately from Node RAM risks silent data loss if the process crashes or splits behind a load balancer. By storing `CollabUpdate` with `w: "majority"` before ACK—and dropping `room` from memory on any write failure—clients retain unsent changes inside `CollabSession` (`needsPush = true`) and converge via state-vector `sync()`.
  3. **Why Fencing Tokens Beyond Redis Redlock/Sentinels**: GC freezes and asynchronous Redis Sentinel failovers can leave two instances simultaneously believing they hold `ode:lock:<docId>`. `Document.collabFence` and `CollabUpdate` index uniqueness enforce database-level single-writer correctness regardless of Redis lease pauses or resets.
  4. **Why Isolating Chromium PDF Export Matters**: Allowing user-supplied rich text inside an in-process Chromium instance risks SSRF against cloud metadata, Redis, or MongoDB. ODE rewrites remote URLs, injects strict CSP, runs `render-proxy -> renderer` on an `internal: true` network with no DB credentials, disables JS, blocks non-`data:` requests, and enforces semaphore backpressure (`PDF_CONCURRENCY=2`).
