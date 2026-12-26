# COMPLETE PROJECT ENGINEERING HANDBOOK
## Docs / Online Document Editor (ODE)

> **Comprehensive Architectural, Algorithmic, Operational & Interview Reference**  
> Reverse-engineered directly from repository source code (`backend/`, `frontend/`, `renderer/`, `deploy/`, `qa/`).

---

## Table of Contents

- [Chapter 00 — Project Overview & Fundamentals](docs/engineering-handbook/00-project-overview.md)
- [Chapter 01 — Requirements, Constraints & Design Principles](docs/engineering-handbook/01-requirements-and-features.md)
- [Chapter 02 — Complete Technology Stack Analysis](docs/engineering-handbook/02-technology-stack.md)
- [Chapter 03 — Technology Decisions & Comparative Trade-offs](docs/engineering-handbook/03-technology-decisions.md)
- [Chapter 04 — Complete System Architecture](docs/engineering-handbook/04-system-architecture.md)
- [Chapter 05 — Complete Folder & File Structure](docs/engineering-handbook/05-folder-structure.md)
- [Chapter 06 — Complete Frontend Internals](docs/engineering-handbook/06-frontend-internals.md)
- [Chapter 07 — Core Algorithms & Distributed Systems Mechanics](docs/engineering-handbook/07-core-algorithms.md)
- [Chapter 08 — Data Flow & Execution Pipelines](docs/engineering-handbook/08-data-flow.md)
- [Chapter 09 — State Management & Internal Data Structures](docs/engineering-handbook/09-state-management.md)
- [Chapter 10 — Performance & Optimization](docs/engineering-handbook/10-performance.md)
- [Chapter 11 — Testing & Quality Engineering](docs/engineering-handbook/11-testing-and-quality.md)
- [Chapter 12 — Complete Engineering Interview Preparation](docs/engineering-handbook/12-interview-preparation.md)
- [Chapter 13 — Developer Operations & Troubleshooting Guide](docs/engineering-handbook/13-developer-operations.md)
- [Chapter 14 — Feature Modification Cookbook](docs/engineering-handbook/14-feature-modification-guide.md)
- [Chapter 15 — Architecture Decision Records (ADRs)](docs/engineering-handbook/15-architecture-decisions.md)
- [Chapter 16 — Comprehensive Glossary](docs/engineering-handbook/16-glossary.md)
- [Chapter 17 — Progressive Learning Roadmap](docs/engineering-handbook/17-learning-roadmap.md)
- [Appendix A — Complete Source File Index](docs/engineering-handbook/references/source-file-index.md)
- [Appendix B — Feature-to-Code Lookup Map](docs/engineering-handbook/references/feature-to-code-map.md)
- [Appendix C — Developer Command Reference](docs/engineering-handbook/references/command-reference.md)
- [Appendix D — Complete Mermaid Diagram Collection](docs/engineering-handbook/ALL_MERMAID_DIAGRAMS.md)

---

# Chapter 00 — Project Overview & Fundamentals

**Docs / Online Document Editor (ODE)** is a full-stack, multi-user, real-time collaborative rich-text document editor engineered for durability, horizontal scalability, and strict server-side authorization.

> **Epistemic Tagging Used Throughout This Handbook**  
> - **Verified Implementation Fact**: Directly observed in repository source files, configs, or tests.  
> - **Code-Based Inference**: Engineering deduction directly supported by code structure/comments.  
> - **Recommendation**: Suggested future improvement beyond the current codebase.  
> - **Unknown Historical Decision**: Original author intent not recorded in the repo; explained via engineering rationale.

---

## 1. What the Project Is and What Problem It Solves

**Verified Implementation Fact**: ODE (`README.md`, `frontend/public/index.html`) is a browser-based collaborative document editor (analogous to Google Docs) with:
- A **React 18 + Quill 2** dark macOS-inspired frontend (`frontend/src/TextEditor.js`, `frontend/src/styles/tokens.css`).
- An **Express 5 + Socket.IO + Mongoose 9** backend (`backend/src/server.js`) backed by **MongoDB 7.0** (with optional replica-set majority durability) and **Redis 7.2** (optional standalone or 3-Sentinel HA coordination).
- An **isolated Chromium PDF renderer** (`renderer/server.js`, `backend/src/services/pdfRenderCore.js`).
- **Explicit exclusion of AI features** (`README.md` line 5: *"No AI features."*, verified in `qa/browser-smoke.js` line 35 which asserts no `✨|Rewrite|Summarize` UI exists).

### The Core Problem It Solves
Building a collaborative document editor exposes four hard distributed-systems problems that naive CRUD + WebSocket apps fail on:
1. **Concurrent Editing Convergence**: Two users editing the same sentence simultaneously must converge to identical document state without overwriting each other. ODE solves this with **Yjs CRDT** (`Y.Doc` / `Y.Text`) over Socket.IO (`collabService.js`, `collabSession.js`).
2. **Crash & Failover Durability**: In-memory edits cannot vanish if a backend crashes or is load-balanced across multiple instances. ODE appends every Yjs update to MongoDB (`CollabUpdate`) with `w: "majority"` and `journal: true` **before** acknowledging or relaying it (`collabService.js:272-296`), guarded by Redis leases + MongoDB monotonic fencing tokens (`fencing.js`).
3. **Offline Continuity & Recovery**: Network drops or accidental tab closures must not lose keystrokes. ODE buffers updates in the client `Y.Doc` and throttled `localStorage` drafts (`drafts.js`), then performs Yjs state-vector synchronization or three-way Operational Transformation (`rebaseDraft`) on reopen.
4. **Live Access Control & Structural Integrity**: Role downgrades, collaborator removals, and document restores must take effect immediately across all backend instances without stale editors overwriting restored state (`restoreCount` collaboration epochs).

---

## 2. Target Users & Main Use Cases

| Persona | Primary Needs | Supported Workflows in ODE |
|---|---|---|
| **Author / Document Owner** | Create, title, edit, organize, share, transfer ownership, delete | `DocumentsDashboard.js`, `NewDocument`, `ShareModal.js`, `documentRoutes.js` |
| **Collaborating Editor** | Real-time co-editing, live cursors/presence, checkpoints, restore, export | `TextEditor.js`, `CollabSession`, `HistoryPanel.js`, `VersionViewer.js`, `exportRoutes.js` |
| **Reviewer / Commenter** | Highlight text, create threaded comments, reply, resolve/re-open | `SidePanel.js` (`CommentCard`), `commentAnchor.js`, `commentRoutes.js` |
| **Read-Only Viewer** | Read live updates, view outline/comments/history, compare versions, export | `withDocumentAccess("read")`, read-only Quill mode (`EditorStatus.js`) |
| **Platform / SRE Operator** | Deploy horizontally, survive Redis/Mongo failovers, monitor `/ready` & `/metrics` | `docker-compose.yml`, `docker-compose.ha.yml`, `RUNBOOKS.md`, `server.js` |

---

## 3. Four Perspectives on the Application

### 3.1 Normal User Perspective
A user signs in with Google (`LoginPage.js`), lands on a dark workspace library (`DocumentsDashboard.js`) supporting search, sort, grid/list layout, starring, and duplicating. Clicking a document opens a distraction-free rich-text editor (`TextEditor.js`) with A4 page rhythm or continuous flow, dark or paper page theme, live collaborator avatars/cursors, inline Find & Replace, an auto-generated Outline, threaded Comments anchored to exact phrases, immutable Version History with word-level diffs, and one-click export to PDF, Word (`.docx`), or Markdown (`.md`).

### 3.2 Frontend Developer Perspective
The frontend is a React 18 Single-Page Application (CRA 5 + React Router 7 + CSS Modules) built around strict DOM/state separation:
- **In-memory security**: Access JWTs never touch `localStorage` (`lib/api.js` `liveToken`); sessions renew transparently via an `HttpOnly` rotating refresh cookie (`AuthContext.js`).
- **Imperative editor isolation**: Quill mutates its own DOM inside `mountRef`, while `EditorToolbar.js` is wrapped in `React.memo()` with no changing props so React reconciliation never destroys Quill's generated pickers.
- **Protocol engine**: `CollabSession` (`lib/collabSession.js`) encapsulates the Socket.IO connection, 30 ms update batching (`outbox`), exponential backoff retries (`[2000, 5000, 10000, 30000]` ms), generation counters to ignore stale callbacks across reconnects/resets, and anti-entropy sync.

### 3.3 Software Architect Perspective
ODE is a **stateless-application, shared-log, fenced-writer** distributed system:
- **Single Source of Truth**: MongoDB is the sole durable store (`Document`, `CollabUpdate`, `Version`, `Comment`, `User`, `Session`, `AuthNonce`).
- **Ephemeral Coordination**: Redis provides Socket.IO pub/sub (`@socket.io/redis-adapter`) and short-lived mutual exclusion leases (`SET ode:lock:<id> NX PX 15000`). Because Redis leases are *advisory* under GC pauses or failover, correctness is enforced in MongoDB via a monotonically increasing `Document.collabFence` token and a partial unique index `{ documentId, epoch, seq }` on `CollabUpdate`.
- **Fail-Closed Design**: If Redis is configured and unreachable, locks fail closed (`coordination.js`); if `NODE_ENV=production` lacks strong secrets or explicit origins, `production.js` refuses to boot; if `PDF_RENDERER_URL` is configured, HTML rendering happens in an isolated container with no network egress (`render` network `internal: true`).

### 3.4 Technical Interviewer Perspective
This codebase demonstrates deep mastery of:
- **CRDT vs OT**: Using Yjs CRDT for live multi-user text and `Y.RelativePosition` for comment anchors, while using Quill Delta `diff`/`transform` (OT) for three-way offline draft rebasing.
- **Split-Brain Prevention**: Why Redis Redlock/leases alone are insufficient (Kleppmann fencing tokens) and how `assertHolder` claim/commit writes prevent stale writers.
- **Security Depth**: Rotating refresh tokens with `prevHash` theft detection and 10 s multi-tab race grace, single-use OAuth nonces, CSP generation (`gen-csp.js`), and SSRF-hardened Chromium PDF rendering.

---

## 4. Feature-to-Code Mapping Table

| Feature | Frontend Entry | Backend Route / Socket | Core Service / Model |
|---|---|---|---|
| **Google Sign-In & Nonce** | `LoginPage.js`, `AuthContext.js` | `POST /auth/nonce`, `POST /auth/google` | `authRoutes.js`, `AuthNonce.js`, `User.js`, `sessions.js` |
| **Session Refresh & Logout** | `AuthContext.js`, `lib/api.js` | `POST /auth/refresh`, `POST /auth/logout` | `sessions.js`, `Session.js`, `middleware/auth.js`, `collaborationSocket.js` |
| **Document Library CRUD** | `DocumentsDashboard.js`, `hooks/useDocuments.js`, `App.js` (`NewDocument`) | `GET/POST /documents`, `GET/PUT/PATCH/DELETE /documents/:id`, `PUT /:id/star`, `POST /:id/duplicate` | `documentRoutes.js`, `Document.js`, `access.js`, `documentAccess.js` |
| **Real-Time Co-Editing** | `TextEditor.js`, `lib/collabSession.js`, `lib/yQuill.js` | Socket events: `join-document`, `yjs-sync`, `yjs-update`, `collab-resync` | `collaborationSocket.js`, `collabService.js`, `CollabUpdate.js`, `coordination.js`, `fencing.js` |
| **Presence & Live Cursors** | `TextEditor.js` (`quill-cursors`, `Avatar.js`) | Socket events: `user-typing`, `cursor-move`, `users-present`, `cursor-update`, `cursor-remove` | `collaborationSocket.js` (cluster-wide `io.in(id).fetchSockets()`) |
| **Sharing & Ownership Transfer** | `ShareModal.js` | `GET/POST /documents/:id/share`, `PATCH/DELETE /:id/share/:userId`, `POST /:id/transfer-ownership` | `shareRoutes.js`, `ownership.js`, `collaborationSocket.js` (`revalidateDocument`) |
| **Threaded & Anchored Comments** | `SidePanel.js`, `lib/commentAnchor.js`, `TextEditor.js` | `POST /comments`, `GET /comments/:documentId`, `POST /:id/reply`, `PATCH /:id/resolve`, `DELETE /:id` | `commentRoutes.js`, `Comment.js`, `collabService.js` (`resolveComments`, `findQuote`) |
| **Version History, Diff & Restore** | `HistoryPanel.js`, `VersionViewer.js`, `TextEditor.js` | `GET /versions`, `GET /versions/:n`, `GET /versions/:n/compare`, `POST /versions`, `POST /versions/:n/restore` | `versionRoutes.js`, `versionService.js`, `diffService.js`, `Version.js` |
| **Offline Draft Recovery** | `TextEditor.js`, `RecoveryDialog.js`, `lib/drafts.js` | N/A (client `localStorage` + `POST /versions` before stale recovery) | `drafts.js` (`hashContent`, `classifyDraft`, `rebaseDraft`) |
| **Find & Replace** | `FindReplaceBar.js`, `lib/rangeHighlight.js` | N/A (client-side Quill + CSS Custom Highlight API) | `rangeHighlight.js` (`CSS.highlights`, `inlineFormatAt`) |
| **Export (PDF / DOCX / MD)** | `TextEditor.js` (`exportAs`), `lib/api.js` (`downloadFile`) | `GET /export/:id/pdf`, `GET /export/:id/docx`, `GET /export/:id/markdown` | `exportRoutes.js`, `deltaConverters.js`, `pdfService.js`, `pdfRenderCore.js`, `renderer/server.js` |
| **Observability & Ops** | N/A | `GET /health`, `GET /ready`, `GET /metrics` | `server.js`, `utils/logger.js`, `utils/metrics.js` |

---

## Cross-References
- Next: [Chapter 01 — Requirements, Constraints & Design Principles](docs/engineering-handbook/01-requirements-and-features.md)
- Source Lookup: [references/feature-to-code-map.md](docs/engineering-handbook/references/feature-to-code-map.md)

---

# Chapter 01 — Requirements, Constraints & Design Principles

## 1. Functional Requirements (Verified Against Source)

| ID | Category | Requirement | Implementation Reference |
|---|---|---|---|
| **FR-01** | Authentication | Users authenticate via Google Identity Services ID tokens verified server-side with audience check and optional/required single-use nonce. | `backend/src/routes/authRoutes.js`, `AuthNonce.js` |
| **FR-02** | Session Lifecycle | Access tokens expire quickly (default 900 s / 15 min) in memory; refresh occurs via rotating `HttpOnly` cookie with CSRF header protection and theft revocation. | `backend/src/services/sessions.js`, `frontend/src/AuthContext.js` |
| **FR-03** | Document Library | Authenticated users list owned and shared documents (excluding full `content` body), create, rename (owner only), star per-user, duplicate (private copy), and delete (owner only, cascading versions/comments/collab log). | `backend/src/routes/documentRoutes.js`, `frontend/src/DocumentsDashboard.js` |
| **FR-04** | Role-Based Access Control | Four strict roles: `owner`, `editor`, `commenter`, `viewer`. Non-members receive HTTP `404` (never `403` to avoid leaking document existence). | `backend/src/services/access.js`, `backend/src/middleware/documentAccess.js` |
| **FR-05** | Ownership Transfer | Owners can atomically transfer ownership to another user; previous owner becomes an `editor`. | `backend/src/services/ownership.js`, `backend/src/routes/shareRoutes.js` |
| **FR-06** | Live Collaboration | Multiple editors edit concurrently via Yjs binary CRDT updates over Socket.IO, seeing live presence avatars, typing indicators, and remote cursors. | `frontend/src/lib/collabSession.js`, `backend/src/sockets/collaborationSocket.js` |
| **FR-07** | Durable Persistence | Every accepted Yjs update is persisted to `CollabUpdate` with majority write concern before acknowledgement or broadcast; materialized lazily to `Document.content`. | `backend/src/services/collabService.js`, `backend/src/config/db.js` |
| **FR-08** | Version History & Restore | Immutable snapshots (`auto`, `checkpoint`, `restore`) with unique `versionNumber` per document, word-level diffs, and epoch-incrementing restores that reset active editing sessions. | `backend/src/routes/versionRoutes.js`, `backend/src/services/versionService.js`, `diffService.js` |
| **FR-09** | Threaded Comments | Commenters/editors/owners create comments anchored via Yjs `RelativePosition`, reply, resolve/re-open, and delete (author or owner only). | `backend/src/routes/commentRoutes.js`, `frontend/src/lib/commentAnchor.js` |
| **FR-10** | Offline Draft Safety | Unsaved client edits are backed up to `localStorage` and classified (`identical`, `recover`, `stale`) on reopen with 3-way OT merge when possible. | `frontend/src/lib/drafts.js`, `frontend/src/components/RecoveryDialog.js` |
| **FR-11** | Rich Editing & Search | Quill 2 formatting toolbar, image embeds (<= 2.5 MB data URIs), outline sidebar, find & replace with CSS Custom Highlight API, page/flow layout toggle. | `frontend/src/TextEditor.js`, `FindReplaceBar.js`, `rangeHighlight.js` |
| **FR-12** | Multi-Format Export | Export readable documents to PDF (Chromium), Word (`.docx`), and Markdown (`.md`) after flushing pending collaborative edits. | `backend/src/routes/exportRoutes.js`, `deltaConverters.js`, `pdfService.js` |

---

## 2. Non-Functional Requirements

| Quality Attribute | Target / Implemented Behavior | Evidence |
|---|---|---|
| **Durability** | Zero loss of acknowledged edits across primary stepdown, primary `SIGKILL`, Redis failover, or backend `SIGKILL`. | `db.js` (`w:"majority"`, `journal:true`, `readConcernLevel:"majority"`), `fencing.js`, `RUNBOOKS.md` |
| **Availability & Fail-Closed Safety** | Readiness endpoint `/ready` reports `503` if MongoDB or Redis (when configured) is down or shutting down. Coordination outages fail closed rather than allowing split-brain writes. | `server.js:101-113`, `coordination.js:110-122` |
| **Horizontal Scalability** | Stateless backend replicas behind Nginx round-robin LB using WebSocket-only transport, Redis adapter pub/sub, and distributed per-document locks. | `deploy/nginx-lb.conf`, `docker-compose.yml` |
| **Security & Isolation** | Helmet headers, strict CORS allowlist, per-route & per-socket TokenBucket rate limiting, `TRUST_PROXY` resolution, strict SPA CSP (`gen-csp.js`), and network-isolated Chromium PDF container. | `server.js`, `frontend/scripts/gen-csp.js`, `renderer/Dockerfile`, `pdfRenderCore.js` |
| **Observability** | Structured JSON-lines logs with sensitive-key scrubbing (`logger.js`), JSON and Prometheus `/metrics` endpoints (`metrics.js`). | `backend/src/utils/logger.js`, `metrics.js` |
| **Bounded Resource Usage** | 1 MB HTTP JSON limit, 10 MB socket frame limit, 8 MB Yjs update limit, 2 MB diff char limit / 4 s timeout, PDF concurrency queue (`MAX=2, QUEUE=6, TIMEOUT=30s`), 20-draft localStorage cap. | `server.js`, `collabService.js`, `diffService.js`, `pdfRenderCore.js`, `drafts.js` |

---

## 3. System Constraints & Current Limitations

**Verified Implementation Fact** (`FINAL_PRODUCT_AUDIT.md`, `RUNBOOKS.md`, source inspection):
1. **No Team / Workspace Hierarchy**: Collaboration is strictly per-document by invited user email. Users must have signed in at least once so a `User` record exists (`shareRoutes.js:69-72`, `ShareModal.js:144`).
2. **Embedded Images as Data URIs**: Images are read via `FileReader.readAsDataURL` up to 2.5 MB (`TextEditor.js:57,300-306`) and embedded inside Quill Deltas / Yjs updates rather than uploaded to object storage (S3/GCS).
3. **Single-Region / At-Most-Once Redis Pub/Sub**: If a backend's Redis subscriber disconnects temporarily, relays published during that gap are not replayed by Redis; ODE compensates via `collab-resync` on subscriber `'ready'`, Yjs pending-struct gap detection, and 30 s anti-entropy sync (`collabSession.js:45-72`).
4. **In-Process Metrics**: `/metrics` stores counters/gauges per backend instance in memory (`metrics.js`) and must be scraped per-instance internally (`nginx-lb.conf` blocks public `/metrics` with `404`).
5. **External Verification Status**: As recorded in `FINAL_PRODUCT_AUDIT.md`, real Google OAuth consent screen flows, shipped Docker images on a registry-enabled host, real iptables partitions, TLS termination, and Trivy scans remain unverified inside the offline sandbox.

---

## 4. Core Engineering Challenges & Design Principles

### Design Principles Derived from the Codebase
1. **Acknowledge Only After Durable Commit**: Neither HTTP nor Socket.IO handlers ever optimistically confirm a write before MongoDB majority persistence succeeds.
2. **Memory Never Runs Ahead of the Database**: On any persistence or fencing failure, `collabService.discardRoom(documentId)` drops the in-memory `Y.Doc` immediately so the next operation rebuilds strictly from MongoDB (`collabService.js:257,280,316`).
3. **Never Trust Advisory Locks Alone**: Redis leases prevent lock contention in the common case, while MongoDB `collabFence` + partial unique `(documentId, epoch, seq)` index guarantee correctness even if a lease expires mid-GC-pause (`fencing.js`).
4. **Fail Closed on Security & Coordination**: Missing `JWT_SECRET`, wildcard `CLIENT_ORIGIN`, `GOOGLE_NONCE=off` in production, unreachable Redis when configured, or missing `AsyncLocalStorage` lock context (`lockContext.isEnforcing()`) all refuse execution explicitly.
5. **Preserve Resource Existence Privacy**: Strangers without document access receive `404 Document not found` across document, version, and comment routes (`withDocumentAccess`, `forComment`).
6. **Immutable History & Monotonic Epochs**: Versions are never edited or deleted (except when the parent document is deleted); restores increment `restoreCount` so old collaboration logs and stale clients cannot corrupt the restored timeline.

---

## Cross-References
- Previous: [Chapter 00 — Project Overview & Fundamentals](docs/engineering-handbook/00-project-overview.md)
- Next: [Chapter 02 — Complete Technology Stack Analysis](docs/engineering-handbook/02-technology-stack.md)

---

# Chapter 02 — Complete Technology Stack Analysis

This chapter documents every runtime, framework, library, and infrastructure component verified in `package.json`, lockfiles, Dockerfiles, and source imports.

---

## 1. Technology Stack Architecture Diagram

![Technology Stack Architecture](docs/engineering-handbook/diagrams/rendered/02-tech-stack-architecture.png)

*Source: [diagrams/mermaid/02-tech-stack-architecture.mmd](docs/engineering-handbook/diagrams/mermaid/02-tech-stack-architecture.mmd)*

This diagram illustrates how client libraries (`Quill 2` ↔ `yjs` ↔ `socket.io-client`) synchronize over WebSockets with backend coordination (`@socket.io/redis-adapter`, `redis`/`ioredis`, `yjs`) and persist durably to MongoDB via `mongoose`, while REST requests pass through Express security middleware and export converters into either `docx` or the isolated `ode-renderer` service.

---

## 2. Frontend Technology Inventory (`frontend/package.json`)

| Name | Version (`package.json`) | Category | Where Used | Purpose in Project |
|---|---|---|---|---|
| **React** (`react`, `react-dom`) | `^18.3.1` | UI Framework | `frontend/src/index.js`, all `.js` UI files | Concurrent `createRoot` rendering, component tree, hooks (`useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`, `useId`). |
| **React Router DOM** (`react-router-dom`) | `^7.0.1` | Client Routing | `App.js`, `LoginPage.js`, `DocumentsDashboard.js`, `TextEditor.js`, `AppSidebar.js` | Declarative routes (`/login`, `/`, `/documents/new`, `/documents/:id`), `PrivateRoute` guard, `NavLink`, programmatic `useNavigate()`. |
| **Create React App** (`react-scripts`) | `^5.0.1` | Build & Dev Toolchain | `package.json` scripts, `Dockerfile` | Bundles via Webpack 5 + Babel, runs ESLint (`eslint-config-react-app`) with warnings-as-errors when `CI=true`, runs Jest tests. |
| **Quill** (`quill`) | `^2.0.3` | Rich-Text Editor Engine | `TextEditor.js`, `VersionViewer.js`, `EditorToolbar.js` | Snow theme WYSIWYG editor, Delta model (`ops`), formatting/lists/embeds/history modules. |
| **Quill Cursors** (`quill-cursors`) | `^4.1.0` | Editor Plugin | `TextEditor.js` (`Quill.register("modules/cursors", QuillCursors)`) | Renders remote collaborator carets and selection highlights with user name/color tags. |
| **Yjs** (`yjs`) | `^13.6.33` | CRDT Engine | `lib/collabSession.js`, `lib/yQuill.js`, `lib/commentAnchor.js` | Conflict-free Replicated Data Type (`Y.Doc`, `Y.Text`), state vectors, incremental binary updates, `RelativePosition` anchors. |
| **Socket.IO Client** (`socket.io-client`) | `^4.8.1` | Realtime Transport | `TextEditor.js`, `lib/collabSession.js` | WebSocket-only (`transports: ["websocket"]`) client with ack timeouts, dynamic `auth` callback, and automatic reconnection. |
| **Lucide React** (`lucide-react`) | `^0.469.0` | Icon Library | All UI components | Tree-shakeable crisp vector icons matching macOS dark aesthetic. |
| **UUID** (`uuid`) | `^11.0.3` | Utility | Declared dependency (`package.json`) | Standard UUID generation utility (present in dependencies; note Yjs uses `crypto.getRandomValues` internally). |
| **Web Vitals** (`web-vitals`) | `^2.1.4` | Telemetry | Declared dependency (`package.json`) | Standard CRA performance measurement package. |
| **Testing Library + Jest DOM** | `@testing-library/react` `^13.4.0`, `jest-dom` `^5.17.0`, `user-event` `^13.5.0` | Testing | `frontend/src/__tests__/*.test.js`, `setupTests.js` | Component & DOM testing in jsdom. |

---

## 3. Backend Technology Inventory (`backend/package.json`)

| Name | Version (`package.json`) | Category | Where Used | Purpose in Project |
|---|---|---|---|---|
| **Node.js** | `22` (`node:22-alpine` in `Dockerfile`, `ci.yml`) | Runtime | All backend, renderer, CLI scripts | Event-driven JS runtime with native `fetch`, `node:test`, `node:async_hooks` (`AsyncLocalStorage`), `node:crypto`. |
| **Express** | `^5.2.1` | Web Framework | `src/server.js`, `src/routes/*.js` | REST routing, JSON parsing (`1mb`), error handling (Express 5 natively catches rejected async route promises). |
| **Mongoose** | `^9.3.0` | MongoDB ODM | `src/config/db.js`, `src/models/*.js`, services | Schema definitions, population, aggregation, atomic `findOneAndUpdate` pipelines, majority write/read concerns. |
| **Socket.IO** | `^4.8.3` | WebSocket Server | `src/sockets/collaborationSocket.js` | Rooms, binary frame transport (`maxHttpBufferSize: 10MB`), handshake auth middleware, ack callbacks, cluster `fetchSockets` & `serverSideEmitWithAck`. |
| **Socket.IO Redis Adapter** (`@socket.io/redis-adapter`) | `^8.3.0` | Cluster Pub/Sub | `src/server.js:181-182` | Bridges Socket.IO rooms, broadcasts, `fetchSockets`, and `serverSideEmitWithAck` across backend replicas. |
| **Yjs** | `^13.6.29` | Server CRDT | `src/services/collabService.js` | Rebuilds server `Y.Doc` from log, validates incoming binary updates, computes state-vector diffs, merges updates during compaction, resolves `RelativePosition`s. |
| **redis** (`node-redis`) & **ioredis** | `^5.11.0` / `^5.10.0` | Redis Clients | `src/services/coordination.js` | `redis` powers standalone Redis mode (`REDIS_URL`); `ioredis` powers Sentinel HA mode (`REDIS_SENTINELS` + `failoverDetector`). |
| **google-auth-library** | `^10.6.1` | OAuth Verification | `src/routes/authRoutes.js` | Verifies Google OAuth2 ID token signatures, expiration, issuer, and `audience` (`GOOGLE_CLIENT_ID`). |
| **jsonwebtoken** | `^9.0.3` | Token Signing | `src/services/sessions.js`, `src/middleware/auth.js` | Signs and verifies HS256 short-lived access JWTs (`sid`, `tv`, `userId`, `email`). |
| **helmet** | `^8.3.0` | HTTP Security | `src/server.js:80` | Sets security headers (`X-Content-Type-Options`, `X-Frame-Options`, CSP, removes `X-Powered-By`, conditional HSTS). |
| **cors** | `^2.8.6` | Cross-Origin Policy | `src/server.js:82`, `config/origins.js` | Strict origin allowlist with `credentials: true` and `X-ODE-CSRF` allowed header. |
| **express-rate-limit** | `^8.7.2` | Rate Limiting | `src/server.js:24-44,126-140` | Per-IP sliding/window quotas (`global`, `auth`, `refresh`, `create`, `share`, `export`, `write`). |
| **proxy-addr** | `^2.0.8` | IP Resolution | `src/utils/clientAddress.js` | Parses `X-Forwarded-For` using `TRUST_PROXY` rules for Socket.IO handshake rate limiting. |
| **diff** | `^8.0.4` | Text Diffing | `src/services/diffService.js` | `diffWordsWithSpace` with 4-second timeout for comparing document revisions. |
| **docx** | `^9.6.1` | Word Generation | `src/routes/exportRoutes.js` | Generates `.docx` OpenXML documents directly from Quill Delta lines and formatting runs. |
| **dotenv** | `^17.3.1` | Configuration | `src/server.js:1` | Loads `.env` environment variables in local development. |
| **puppeteer-core** | `^25.16.0` (optional) | Browser Automation | `src/services/pdfRenderCore.js`, `renderer/package.json` | Drives headless Chromium to render sanitized HTML to A4 PDFs (in-process fallback or isolated `ode-renderer` container). |

---

## 4. Infrastructure & Tooling Stack

| Layer | Technology | Version | Role |
|---|---|---|---|
| **Database** | MongoDB | `7.0` (`mongo:7.0`) | Primary durable document, log, version, comment, user, nonce, and session store; supports 3-member replica set `rs0`. |
| **Coordination** | Redis | `7.2` (`redis:7.2-alpine`) | Distributed advisory leases + Socket.IO pub/sub; supports 1 primary + 2 replicas + 3 Sentinels (`quorum 2`). |
| **Reverse Proxy / Static Web** | Nginx | `1.27` (`nginx:1.27-alpine`) | Load balancer (`deploy/nginx-lb.conf`), frontend SPA static server (`frontend/nginx.conf`), and isolated render proxy (`deploy/nginx-render-proxy.conf`). |
| **Container Init** | `tini` | Alpine pkg | PID 1 signal forwarding & zombie reaping in `backend/Dockerfile` and `renderer/Dockerfile` (Compose also uses `init: true` on `renderer`). |
| **Browser / E2E QA** | Playwright | Used by `qa/browser-*.js` | Automated multi-browser verification (installed externally when running `qa/` browser smokes). |

---

## 5. How the Libraries Interact End-to-End

1. **Keystroke to Storage**: `Quill 2` emits a Delta (`text-change`) → `yQuill.js` applies it to `Y.Text` inside `yjs` → `CollabSession` batches binary updates over `socket.io-client` → `socket.io` server validates JWT via `jsonwebtoken` and checks `TokenBucket` → `collabService.js` acquires a lock via `redis`/`ioredis` and fencing token via `mongoose` → writes binary `CollabUpdate` to MongoDB → `@socket.io/redis-adapter` relays the update to peers on all backend instances → `quill-cursors` & `yQuill` update peer screens.
2. **Export Pipeline**: `exportRoutes.js` flushes pending Yjs updates into `Document.content` → `deltaConverters.js` transforms Delta ops into HTML, Markdown, or structured lines → `.docx` uses `docx`, `.md` returns Markdown directly, and `.pdf` passes strict CSP HTML over internal HTTP (`render-proxy`) to `ode-renderer` running `puppeteer-core` + Chromium.

---

## Cross-References
- Previous: [Chapter 01 — Requirements, Constraints & Design Principles](docs/engineering-handbook/01-requirements-and-features.md)
- Next: [Chapter 03 — Technology Decisions & Comparative Trade-offs](docs/engineering-handbook/03-technology-decisions.md)

---

# Chapter 03 — Technology Decisions & Comparative Trade-offs

> **Note on Epistemic Honesty**: Where the repository comments or verification documents explicitly state a reason (e.g. `README.md`, `coordination.js`, `fencing.js`, `pdfRenderCore.js`), it is cited as a **Verified Fact**. Where historical choice discussions are absent (e.g. React vs Vue, Express vs Fastify), this chapter provides an **Engineering Rationale** explaining why the chosen technology fits and what trade-offs exist.

---

## 1. Frontend Stack Comparisons

### 1.1 React 18 vs. Vue 3 vs. Angular

| Dimension | React 18 (Chosen) | Vue 3 | Angular |
|---|---|---|---|
| **Imperative DOM Integration** | `useRef` + `useEffect` + `React.memo()` cleanly isolate Quill's mutable DOM (`EditorToolbar.js`, `TextEditor.js`) from React reconciliation. | `onMounted` + `ref` works similarly; `v-pre` can skip template compilation. | Component encapsulation + `ElementRef` works, but heavy zone/DI lifecycle adds boilerplate around non-Angular libraries. |
| **Ecosystem & Hiring** | Largest ecosystem; standard CRA/RTL testing (`@testing-library/react`). | Simpler SFC ergonomics, smaller ecosystem for niche rich-text wrappers. | Batteries-included framework (RxJS, DI, router), steeper onboarding curve. |
| **Disadvantages in ODE** | Manual memoization (`React.memo` on `EditorToolbar`) and careful `useEffect` dependency arrays (`TextEditor.js` has 12+ effects with ref bridges) are required to avoid stale closures and double-mounts under `StrictMode`. | Template reactivity avoids some `useCallback`/ref boilerplate. | Heavyweight for a 3-route SPA (`/login`, `/`, `/documents/:id`). |
| **Cost to Replace** | **High**: Rewrite all 16 UI components, `AuthContext`, `useDocuments`, and 7 Jest test suites. | — | — |

### 1.2 JavaScript (ES Modules) vs. TypeScript

| Dimension | Plain JavaScript (Chosen) | TypeScript |
|---|---|---|
| **Velocity & Simplicity** | Zero type-compilation step; shares idioms directly with the CommonJS Node backend; relies on JSDoc comments for module contracts (`collabSession.js`, `drafts.js`, `api.js`). | Catches shape mismatches (`Delta`, `Comment.anchor`, `CollabSession` callbacks) at compile time. |
| **Disadvantages Observed** | Payload shape bugs (such as `replies.userId` missing `ref` or `position` shapes) are only caught at runtime or in tests; `TextEditor.js` (1,275 lines) relies on discipline for ref/state contracts. | Adds `tsconfig.json`, build config, and type definitions for `quill`, `quill-cursors`, and `yjs`. |
| **Cost to Replace** | **Moderate**: Incremental adoption possible via `allowJs` + `checkJs` or file-by-file `.ts`/`.tsx` migration. | — |

### 1.3 Create React App (`react-scripts 5.0.1` / Webpack 5) vs. Vite

| Dimension | CRA 5 / Webpack 5 (Chosen) | Vite (Rollup + esbuild) |
|---|---|---|
| **Behavior in ODE** | Out-of-the-box Jest (`react-scripts test`), ESLint (`CI=true`), and `INLINE_RUNTIME_CHUNK=false` support (`frontend/Dockerfile:15`) needed for strict script CSP (`gen-csp.js`). | Dramatically faster HMR and production builds; uses Vitest instead of Jest. |
| **Disadvantages** | CRA is officially unmaintained/deprecated by React; required `overrides` in `frontend/package.json` (`serialize-javascript`, `postcss`, `nth-check`, `svgo`, `webpack-dev-middleware`) to patch transitive CVEs; requires Jest `transformIgnorePatterns` for ESM `yjs`/`lib0`. | Would require replacing Jest test setup and verifying CSP inline-script policy. |
| **Recommendation** | Migrate to Vite + Vitest in a future maintenance cycle to eliminate CRA's unmaintained Webpack 4/5 dependency chain. | — |

### 1.4 CSS Modules + Design Tokens vs. Tailwind CSS vs. Styled-Components

| Dimension | CSS Modules + CSS Variables (Chosen) | Tailwind CSS | styled-components (CSS-in-JS) |
|---|---|---|---|
| **CSP Compatibility** | **Excellent**: Compiles to static `.css` files served by Nginx with zero runtime `<style>` tag injection (`style-src 'self'` works for app CSS; `'unsafe-inline'` in `gen-csp.js` is only needed for Quill/GIS inline attributes). | **Excellent**: Static CSS output, fast utility authoring. | **Poor for strict CSP**: Injects runtime `<style>` tags unless configured with nonces. |
| **Runtime Overhead** | Zero JS runtime cost; theme switching (`dark` vs `paper` page via `document.documentElement.dataset.page`) happens via pure CSS variables (`tokens.css`). | Zero runtime cost. | Runtime style serialization overhead during typing/re-renders. |
| **Maintainability** | Scoped per component (`*.module.css`), zero naming collisions, clear design tokens. | Can clutter JSX with long utility chains. | Tightly couples styles to React components. |

---

## 2. Rich-Text & Collaboration Architecture Comparisons

### 2.1 Quill 2 (`quill@^2.0.3`) vs. ProseMirror / TipTap / Slate

| Dimension | Quill 2 (Chosen) | ProseMirror / TipTap | Slate |
|---|---|---|---|
| **Data Model Alignment with Yjs** | **1:1 Delta Match**: Quill's native format is `{ ops: [...] }` Delta, and `Y.Text` natively speaks Quill Delta (`ytext.applyDelta(delta.ops)`, `ytext.toDelta()`). Result: `frontend/src/lib/yQuill.js` is **only 53 lines of code**! | Requires `y-prosemirror` tree-to-`Y.XmlFragment` mapping, custom schema plugins, and heavier sync bindings. | Requires `slate-yjs` and custom normalization rules; historically more fragile across browser IMEs. |
| **Batteries Included** | Snow theme toolbar, clipboard, history, snow CSS, and `quill-cursors` work out of the box. | TipTap provides polished React components; raw ProseMirror requires building all UI. | Headless; must build toolbar, theme, and cursor overlays manually. |
| **Disadvantages in ODE** | Fixed flat document model (no nested tables/multi-column blocks out of the box); toolbar DOM must be shielded from React (`EditorToolbar.js` `memo`). | Superior extensibility for complex block editors (Notion-style). | — |

### 2.2 Yjs CRDT vs. Operational Transformation (OT / ShareDB)

| Dimension | Yjs CRDT (Chosen) | Centralized OT (e.g., ShareDB) |
|---|---|---|
| **Offline & Peer Convergence** | Mathematical CRDT convergence: arbitrary offline edits, reordered messages, and multi-instance relays converge identically without a single central transformation server. `Y.applyUpdate` is **idempotent**. | Requires strict total ordering through a central transform server; offline divergence requires complex client-side composition/rebasing. |
| **Comment Anchoring** | `Y.RelativePosition` attaches directly to character item IDs (`commentAnchor.js`), automatically surviving concurrent inserts/deletes. | Requires transforming comment offsets against every operation on the server and all clients. |
| **Log Compaction** | `Y.mergeUpdates()` (`collabService.js:165`) collapses 100+ binary updates into 1 compact binary state update idempotently. | Snapshot + op log trimming must carefully coordinate version numbers. |
| **Disadvantages / Memory** | Yjs keeps deleted item metadata (tombstones) inside `Y.Doc` for convergence; mitigated in ODE by `compactLocked`, `release()` memory eviction when rooms empty, and `restoreCount` epochs. | Smaller per-character metadata overhead in very long-lived documents. |

### 2.3 Socket.IO 4 vs. Raw WebSockets (`ws`) vs. Server-Sent Events (SSE)

| Dimension | Socket.IO 4 (Chosen) | Raw `ws` | SSE + HTTP POST |
|---|---|---|---|
| **Protocol Ergonomics** | Built-in rooms (`io.in(docId)`), per-emit **acknowledgement callbacks with timeouts** (`socket.timeout(10000).emit(...)`), connection middleware, and `@socket.io/redis-adapter` (`fetchSockets()`, `serverSideEmitWithAck()`). | Must hand-build framing, rooms, request-response correlation IDs, reconnect backoff, and Redis pub/sub fan-out. | Unidirectional server→client; every keystroke batch requires separate HTTP POSTs. |
| **Load Balancing Trade-off** | ODE explicitly configures `transports: ["websocket"]` (`TextEditor.js:394`), eliminating HTTP long-polling and avoiding sticky-session (`ip_hash`) requirements in Nginx (`deploy/nginx-lb.conf:5`). | Same WebSocket-only advantage. | Works over standard HTTP/2 without upgrade headers. |

---

## 3. Backend, Storage & Rendering Comparisons

### 3.1 Express 5 vs. Fastify vs. NestJS

| Dimension | Express 5 (`^5.2.1`, Chosen) | Fastify | NestJS |
|---|---|---|---|
| **Async Error Handling** | Express 5 automatically forwards rejected async route promises to the error middleware (`server.js:153`), removing manual `try/catch` boilerplate around async handlers while keeping standard `(req, res, next)` middleware. | Native async/await + JSON schema validation, higher raw JSON throughput. | Opinionated TypeScript OOP/DI framework. |
| **Ecosystem Fit** | Seamless integration with `helmet`, `cors`, `express-rate-limit`, and `http.createServer` shared with Socket.IO. | Requires `@fastify/*` adapters. | Overkill for 6 focused route modules. |

### 3.2 MongoDB + Mongoose vs. PostgreSQL

| Dimension | MongoDB 7.0 + Mongoose 9 (Chosen) | PostgreSQL |
|---|---|---|
| **Schema Fit** | Stores variable-shape Quill Delta JSON (`Document.content`, `Version.content`), embedded `collaborators[]` and `replies[]` arrays, binary `Buffer` logs (`CollabUpdate`), and native **TTL indexes** (`Session`, `AuthNonce`). | Would require `JSONB` for Deltas/replies, `BYTEA` for Yjs updates, and external cron/pg_cron for TTL cleanup. |
| **Atomic Conditional Fencing** | Single-document `findOneAndUpdate` with aggregation update pipeline (`ownership.js`, `sessions.js`) and `w: "majority"` / `readConcern: "majority"` (`db.js`) gives linearizable single-doc updates without multi-row transactions. | ACID transactions and `SELECT ... FOR UPDATE` are native and strong for relational joins. |
| **Trade-off** | No multi-document joins (requires explicit `.populate("editedBy")` and cascade deletes in `documentRoutes.js:169-173`). | Better for complex cross-entity analytics or workspaces/orgs. |

### 3.3 Redis Lease + MongoDB Fencing vs. Redis-Only Redlock vs. DB-Only Locking

**Verified Fact** (`coordination.js:18-21`, `fencing.js:7-20`, `B2_VERIFICATION.md`):
- **Why not Redis-only locking (even Redlock)?** Redis replication is asynchronous; a Redis failover can lose an acknowledged lock key, and a paused Node process (GC/CPU stall) can wake up after its 15 s TTL expired and write stale data.
- **Why not MongoDB-only locking?** Polling MongoDB for lock contention under bursty collaborative typing (60 updates/sec) would create heavy database write/read contention.
- **ODE's Hybrid Solution**:
  1. **In-process Promise queue** (`coordination.js` `local` Map) serializes local callers at zero network cost.
  2. **Redis `SET NX PX`** provides fast mutual exclusion in the common case (failing closed if Redis is unreachable).
  3. **MongoDB `collabFence` + partial unique `{documentId, epoch, seq}` index** provides the *durable* fencing authority so stale lease holders are rejected atomically.

### 3.4 Isolated Headless Chromium (`ode-renderer`) vs. In-Process Puppeteer vs. `pdfkit`

| Dimension | Isolated `ode-renderer` Container (Chosen) | In-Process `puppeteer-core` | Pure-JS `pdfkit` |
|---|---|---|---|
| **Visual Fidelity** | Full CSS Paged Media (`@page`), system/Noto emoji fonts, CJK/Unicode text shaping, base64 images, blockquotes, code blocks, checklists. | Same rendering fidelity, **but** embeds Chromium inside the API container with DB/Redis credentials and network access. | Requires manually implementing line-wrapping, pagination, font embedding, and HTML/image layout. |
| **Security Isolation** | **Defense-in-Depth (`docker-compose.yml`, `renderer/server.js`)**: Runs in a separate container on an `internal: true` Docker network (no internet, no Mongo, no Redis), read-only rootfs, `cap_drop: [ALL]`, non-root `10001:10001`, JS disabled, request interception (`data:` only), and `unshare -n` kernel netns when permitted. | Higher blast radius if a Chromium RCE occurs. | Zero browser attack surface. |

### 3.5 `node:test` (Backend) vs. Jest (Frontend)

- **Backend (`node:test`)**: Built into Node 22 with zero external runner dependencies, clean subtest isolation, native ESM/CJS support, and fast execution across unit (`fakeModels.js`) and real-process integration suites (`replset.test.js`, `cluster.test.js`).
- **Frontend (`Jest` + React Testing Library)**: Standard CRA runner integrated with Babel/JSX transforms and `jsdom` DOM simulation (requires `transformIgnorePatterns: ["/node_modules/(?!(yjs|lib0)/)"]` in `frontend/package.json` and `webcrypto` polyfill in `setupTests.js`).

---

## Cross-References
- Previous: [Chapter 02 — Complete Technology Stack Analysis](docs/engineering-handbook/02-technology-stack.md)
- Next: [Chapter 04 — Complete System Architecture](docs/engineering-handbook/04-system-architecture.md)

---

# Chapter 04 — Complete System Architecture

## 1. High-Level System & Deployment Architecture

![High-Level System & Deployment Architecture](docs/engineering-handbook/diagrams/rendered/01-system-architecture.png)

*Source: [diagrams/mermaid/01-system-architecture.mmd](docs/engineering-handbook/diagrams/mermaid/01-system-architecture.mmd)*

**Diagram Explanation**:
- **Public Entry (`deploy/nginx-lb.conf`)**: Only Nginx (`lb`) publishes ports: `:8080` routes web traffic to the `frontend` Nginx container serving the built React SPA; `:8081` load-balances REST and WebSocket (`/socket.io/`) traffic round-robin across `backend1` and `backend2` while blocking `/metrics` publicly (`return 404`) and keeping `/export/` immune from `http_503` upstream failover poisoning.
- **Backend Tier (`backend/src/server.js`)**: Stateless Node 22 containers running Express 5 + Socket.IO 4. Read-only rootfs, dropped Linux capabilities, `tini` PID 1.
- **Coordination & Data Tier**: `mongo` (MongoDB 7.0 standalone or 3-member `rs0` replica set) and `redis` (Redis 7.2 standalone or primary + 2 replicas + 3 Sentinels) live purely on the internal Docker network.
- **Isolated Render Tier**: Backends send HTML to `render-proxy` (`deploy/nginx-render-proxy.conf`), which bridges the `default` network to the `render` network (`internal: true`, `gateway_mode_ipv4=isolated`), reaching `renderer` (`renderer/server.js`) via bearer token authentication.

---

## 2. Backend Entry Point & Initialization Sequence

![Application Boot & Authentication Initialization Sequence](docs/engineering-handbook/diagrams/rendered/05-app-initialization-sequence.png)

*Source: [diagrams/mermaid/05-app-initialization-sequence.mmd](docs/engineering-handbook/diagrams/mermaid/05-app-initialization-sequence.mmd)*

### 2.1 Backend Startup (`backend/src/server.js:246-267`)
When executed directly (`require.main === module`):
1. **Environment Load**: Line 1 executes `require("dotenv").config()`.
2. **Secret Validation**: Exits with code `1` if `JWT_SECRET` is missing.
3. **Production Fail-Closed Check**: When `NODE_ENV === "production"`, `config/production.js` validates:
   - `JWT_SECRET` >= 32 chars and not in `PLACEHOLDERS` (`change-me`, `secret`, etc.).
   - `CLIENT_ORIGIN` is explicitly set and not `*`.
   - `GOOGLE_NONCE !== "off"`.
   - If `COOKIE_SAMESITE=none`, `TLS_TERMINATED=1` must be set.
   - Missing `GOOGLE_CLIENT_ID` logs a warning (`config.google_client_id_missing`) rather than crashing (sign-in returns `503`).
4. **MongoDB Connection (`config/db.js`)**: Connects with explicit `{ w: "majority", journal: true, readConcernLevel: "majority" }`. Exits `1` on failure.
5. **`startServer()` (`server.js:177-242`)**:
   - Calls `coordination.init()` to connect Redis (`standalone` via `redis`, `sentinel` via `ioredis`, or `null` single-instance mode).
   - If Redis is enabled, attaches `@socket.io/redis-adapter` with `requestsTimeout = CLUSTER_ACK_TIMEOUT_MS` (5000 ms).
   - Checks `Version.collection.indexes()` for unique `{ documentId: 1, versionNumber: 1 }` and updates metric `version_unique_index` (`1` or `0`), logging a warning if migration is needed.
   - Calls `createHttpServer({ adapter })` (creates Express app + `http.Server` + `collaborationSocket` attached via `app.set("io", io)`).
   - Binds HTTP port (`PORT` or `3000`).
   - Attaches a listener on `redis.sub.on("ready")` so after any Redis subscriber reconnect, local clients receive `"collab-resync"` after `RESYNC_DELAY_MS` (500 ms).
   - Registers `SIGTERM` and `SIGINT` handlers calling `shutdown(sig)`.

### 2.2 Graceful Shutdown (`server.js:214-240`)
1. Sets `state.shuttingDown = true` → `/ready` immediately returns `503` so the load balancer stops routing new traffic.
2. Starts a `SHUTDOWN_TIMEOUT_MS` (15,000 ms) hard kill timer (`process.exit(1)`).
3. Calls `server.close()`, disconnects all Socket.IO clients (`io.disconnectSockets(true)`), and closes idle HTTP keep-alive connections (`server.closeIdleConnections()`).
4. Calls `collab.flushAll()` to materialize active in-memory `Y.Doc` edits to MongoDB.
5. Calls `coordination.drain(5000)` to wait for in-flight locked operations (such as `session-end` snapshots triggered by the socket disconnects).
6. Resets rooms (`collab._resetForTests()`), closes Socket.IO (`io.close()`), closes remaining HTTP connections, calls `coordination.shutdown()` (releases any remaining Redis leases via Lua compare-and-delete and quits Redis clients), and disconnects Mongoose.

---

## 3. Module Dependency Architecture

![Backend Module Dependency Architecture](docs/engineering-handbook/diagrams/rendered/04-module-dependency-map.png)

*Source: [diagrams/mermaid/04-module-dependency-map.mmd](docs/engineering-handbook/diagrams/mermaid/04-module-dependency-map.mmd)*

### Module Boundary Rules
- **Routes (`src/routes/`)**: Own HTTP parameter parsing, request validation, HTTP status codes, and calling `app.get("io")` for cross-instance socket notifications (`comments-changed`, `document-restored`, `revalidateDocument`, `closeDocument`). Never manipulate `Y.Doc` directly; delegate to `collabService`.
- **Middleware (`src/middleware/`)**:
  - `auth.js`: `verifyToken` (HS256) + `sessionState` (verifies `User` exists, `Session` exists if `sid` present, and `tv === user.tokenVersion`). Fails closed with `503` on DB error.
  - `documentAccess.js`: `withDocumentAccess(need)` authorizes against `"owner collaborators"` projection *first* (preventing unauthorized users from triggering `collab.flush`), flushes pending collab edits, reloads full document, and attaches `req.doc` + `req.role`.
- **Services (`src/services/`)**: Contain all domain logic, concurrency locking (`coordination.js` + `lockContext.js` + `fencing.js`), CRDT state (`collabService.js`), versioning (`versionService.js`), diffs (`diffService.js`), sessions (`sessions.js`), ownership transfer (`ownership.js`), and export rendering (`deltaConverters.js`, `pdfService.js`, `pdfRenderCore.js`).
- **Models (`src/models/`)**: Pure Mongoose schema and index definitions.

---

## 4. Middleware Pipeline, Rate Limiting & Error Handling (`server.js`)

Request execution order in `createApp()`:
1. `app.set("trust proxy", ...)` if `TRUST_PROXY` is set.
2. `helmet({ hsts: TLS_TERMINATED === "1" ? ... : false })`.
3. `cors({ origin: allowedOrigins(), credentials: true, methods: [...], allowedHeaders: ["Content-Type", "Authorization", "X-ODE-CSRF"], maxAge: 600 })`.
4. `express.json({ limit: "1mb" })`.
5. Metrics instrumentation middleware (`http_requests_total`, `http_5xx_total`, `authz_denied_total`, `http_rate_limited_total`, `http_request_ms`).
6. Un-rate-limited operational probes: `GET /health` (liveness), `GET /ready` (Mongo ping + Redis ping + `!shuttingDown`), `GET /metrics` (optional `METRICS_TOKEN` constant-time bearer check).
7. **Rate Limiters (`express-rate-limit`)**:
   - Global: 600 req / 60 s (`RATE_LIMIT_GLOBAL`)
   - `/auth/refresh`: 600 req / 15 min (`RATE_LIMIT_REFRESH`) — intentionally separate from `/auth` so NAT-shared users refreshing cookies don't exhaust sign-in quota!
   - `/auth` (excluding `/refresh`): 30 req / 15 min (`RATE_LIMIT_AUTH`)
   - `POST /documents`: 60 req / 10 min (`RATE_LIMIT_CREATE`)
   - `/documents/:id/share` & `/transfer-ownership`: 100 req / 15 min (`RATE_LIMIT_SHARE`)
   - `/export`: 30 req / 10 min (`RATE_LIMIT_EXPORT`)
   - Write routes (`duplicate`, `versions`, `restore`, `comments` POST/reply/resolve/delete): 120 req / 60 s (`RATE_LIMIT_WRITE`).
8. Route mounts: `/auth`, `/documents` (3 routers), `/comments`, `/export`.
9. 404 catch-all (`{ message: "Not found" }`) and 4-arg error handler (`413` body too large, `400` JSON parse errors, `500` generic JSON without stack traces).

---

## 5. Configuration & Build Architecture

- **Frontend Build (`frontend/Dockerfile`, `frontend/scripts/gen-csp.js`)**: Multi-stage build (`node:22-alpine` → `nginx:1.27-alpine`). Public `REACT_APP_*` values are baked into static JS at build time (`CI=true`, `GENERATE_SOURCEMAP=false`, `INLINE_RUNTIME_CHUNK=false`). `gen-csp.js` dynamically generates `/etc/nginx/ode-csp.inc` allowing `connect-src` for both `https:` and `wss:` origins of the configured API/socket URLs, `script-src 'self' https://accounts.google.com/gsi/client`, and `frame-src https://accounts.google.com/gsi/`.
- **Backend Build (`backend/Dockerfile`)**: Installs production dependencies with `PUPPETEER_SKIP_DOWNLOAD=1` and `--omit=optional`, omitting Chromium completely when deployed with the separate `renderer` service.
- **Renderer Build (`renderer/Dockerfile`)**: Installs `chromium`, `font-noto`, `font-noto-emoji`, `tini`, and runs `renderer/server.js` as UID `10001`.

---

## Cross-References
- Previous: [Chapter 03 — Technology Decisions & Comparative Trade-offs](docs/engineering-handbook/03-technology-decisions.md)
- Next: [Chapter 05 — Complete Folder & File Structure](docs/engineering-handbook/05-folder-structure.md)

---

# Chapter 05 — Complete Folder & File Structure

## 1. Verified Repository Tree

```text
p6/
├── .github/workflows/ci.yml           # CI pipeline: backend unit, real DB/Redis integration, frontend test+build, compose smoke
├── docker-compose.yml                 # Production-style stack: lb, frontend, backend1/2, render-proxy, renderer, mongo, redis
├── docker-compose.ha.yml              # HA overlay: 3-member Mongo rs0 + 1+2 Redis + 3 Sentinels
├── README.md, RUNBOOKS.md, CHANGELOG.md, FINAL_PRODUCT_AUDIT.md, PHASE*_VERIFICATION.md
├── backend/
│   ├── Dockerfile                     # Node 22 Alpine API image (no Chromium; uses tini)
│   ├── package.json, package-lock.json
│   ├── .env.example, .env
│   ├── scripts/
│   │   └── migrate-version-index.js   # CLI migration for unique (documentId, versionNumber) index + rollback
│   ├── src/
│   │   ├── server.js                  # Express app factory, HTTP + Socket.IO wiring, startServer, shutdown
│   │   ├── config/
│   │   │   ├── db.js                  # Mongoose connect with explicit w:majority, journal:true, readConcern:majority
│   │   │   ├── origins.js             # allowedOrigins() parser from CLIENT_ORIGIN / SOCKET_URL
│   │   │   └── production.js          # Fail-closed startup guard for NODE_ENV=production
│   │   ├── middleware/
│   │   │   ├── auth.js                # verifyToken, sessionState, requireAuth
│   │   │   └── documentAccess.js      # withDocumentAccess(need): auth-before-flush, role check, 404 stealth
│   │   ├── models/
│   │   │   ├── AuthNonce.js           # SHA-256 single-use OAuth nonce (TTL 600s)
│   │   │   ├── CollabUpdate.js        # Append-only Yjs binary log per epoch, unique partial {documentId, epoch, seq}
│   │   │   ├── Comment.js             # Comments + Yjs RelativePosition anchor + quote + resolved + replies[]
│   │   │   ├── Document.js            # Title, materialized Delta content, owner, collaborators[], collabFence, restoreCount
│   │   │   ├── Session.js             # Refresh session store (refreshHash, prevHash, TTL expiresAt, absoluteExpiresAt)
│   │   │   ├── User.js                # googleId, email, name, avatar, tokenVersion
│   │   │   └── Version.js             # Immutable revision snapshots (auto/checkpoint/restore), unique versionNumber
│   │   ├── routes/
│   │   │   ├── authRoutes.js          # POST /nonce, /google, /refresh, /logout
│   │   │   ├── commentRoutes.js       # POST /, GET /:documentId, POST /:id/reply, PATCH /:id/resolve, DELETE /:id
│   │   │   ├── documentRoutes.js      # GET /, POST /, GET /:id, POST /:id/duplicate, PUT /:id/star, PUT/PATCH/DELETE /:id
│   │   │   ├── exportRoutes.js        # GET /:id/pdf, /:id/docx, /:id/markdown
│   │   │   ├── shareRoutes.js         # GET/POST /:id/share, PATCH/DELETE /:id/share/:userId, POST /:id/transfer-ownership
│   │   │   └── versionRoutes.js       # GET /:id/versions, /:n, /:n/compare, POST /:id/versions, POST /:n/restore
│   │   ├── services/
│   │   │   ├── access.js              # getDocumentAccess, canEdit, canComment
│   │   │   ├── collabService.js       # Yjs room cache, sync, applyClientUpdate, materialize, compact, comment anchors
│   │   │   ├── coordination.js        # Local queue + Redis/Sentinel NX PX lease + fail-closed shutdown/drain
│   │   │   ├── deltaConverters.js     # toLines, deltaToHtml, deltaToMarkdown, deltaToPlainText, safeFilename
│   │   │   ├── diffService.js         # diffDeltas (diffWordsWithSpace, 2M char cap, 4s timeout)
│   │   │   ├── documentStore.js       # snapshotStored helper
│   │   │   ├── fencing.js             # acquire, holder, fenceFilter, assertHolder, guardedUpdate
│   │   │   ├── lockContext.js         # AsyncLocalStorage propagation of active document lock & fence token
│   │   │   ├── ownership.js           # Atomic single-doc aggregation pipeline ownership transfer
│   │   │   ├── pdfRenderCore.js       # Headless Chromium PDF render, concurrency queue, SSRF & netns isolation
│   │   │   ├── pdfService.js          # buildHtml + remote renderer HTTP client / local fallback
│   │   │   ├── presenceService.js     # Legacy in-memory presence map (superseded in socket by fetchSockets)
│   │   │   ├── sessions.js            # Cookie issuance, atomic refresh rotation, reuse detection, CSRF check
│   │   │   ├── textStats.js           # plainText, isBlank, stats, snippetOf, sameContent
│   │   │   └── versionService.js      # createVersion ($inc atomic), autoSnapshot policy, latestVersion
│   │   ├── sockets/
│   │   │   └── collaborationSocket.js # Socket.IO auth, TokenBuckets, room join/sync/update/cursors, cluster calls
│   │   └── utils/
│   │       ├── clientAddress.js       # proxy-addr IP extractor for TRUST_PROXY
│   │       ├── logger.js              # JSON-lines logger with sensitive key scrubbing
│   │       ├── metrics.js             # In-process counters/gauges/histograms + Prometheus exposition
│   │       └── tokenBucket.js         # In-memory TokenBucket rate limiter
│   ├── load/                          # B3 load & fault-injection suite (loadtest.js, failures.js, soak.js, lib.js, etc.)
│   └── test/                          # 13 unit/in-process tests, e2e-server.js, helpers/, 18 real-DB integration tests
├── frontend/
│   ├── Dockerfile, nginx.conf, security-headers.inc, scripts/gen-csp.js
│   ├── package.json, package-lock.json, .env.example, .env
│   ├── public/                        # index.html (GIS script + CSP meta/manifest), icons
│   └── src/
│       ├── index.js, App.js           # Root mount + AuthProvider + ToastProvider + Router
│       ├── AuthContext.js             # In-memory JWT + /auth/refresh under navigator.locks + signOut
│       ├── LoginPage.js               # Google Sign-In button + nonce fetch + blocked/failed/unconfigured UI
│       ├── DocumentsDashboard.js      # Document library grid/list, search, filter, sort, duplicate, star, delete
│       ├── ShareModal.js              # Collaborator invite, role selector, ownership transfer confirmation
│       ├── TextEditor.js              # Master editor view: Quill, CollabSession, drafts, comments, history, export
│       ├── hooks/useDocuments.js      # Document list CRUD hook with optimistic star rollback
│       ├── components/                # AppSidebar, EditorStatus, EditorToolbar, FindReplaceBar, HistoryPanel, RecoveryDialog, SidePanel, VersionViewer
│       ├── components/ui/             # Avatar, Dialog/ConfirmDialog, Menu/MenuItem, ToastProvider/useToast
│       ├── lib/                       # api.js, collabSession.js, commentAnchor.js, drafts.js, format.js, rangeHighlight.js, textOf.js, yQuill.js
│       ├── styles/                    # tokens.css, editor.css, *.module.css
│       └── __tests__/                 # 7 Jest + React Testing Library test suites
├── renderer/
│   ├── Dockerfile, package.json, server.js  # Isolated HTTP -> pdfRenderCore.js service
├── deploy/
│   ├── nginx-lb.conf, nginx-render-proxy.conf, mongo-init.js
│   ├── ha/                            # mongo-ha-init.js, redis-node.sh, sentinel.sh
│   ├── local-substitute/              # Offline Docker build substitutes
│   └── external-verification/         # 00-preflight..06-trivy scripts, TLS & partition test harnesses
├── docs/
│   ├── phase6-external-verification/  # External host verification guides
│   └── engineering-handbook/          # This complete engineering handbook
└── qa/                                # 15 end-to-end Playwright, cluster, HA failover, resilience, TLS scripts
```

---

## 2. Critical File Responsibilities & Fragility Warnings

| File | Key Exports | Who Uses It | What Breaks If Modified Incorrectly |
|---|---|---|---|
| `backend/src/services/collabService.js` | `sync`, `applyClientUpdate`, `flush`, `flushLocked`, `startEpochLocked`, `release`, `drop`, `compact`, `resolveComments`, `anchorFor` | `collaborationSocket.js`, `documentAccess.js`, `documentRoutes.js`, `versionRoutes.js`, `commentRoutes.js` | Breaking `discardRoom` on error lets stale memory diverge from MongoDB; breaking `seedDelta` trailing `\n` misaligns Quill/Yjs character offsets; breaking `seq` breaks fencing. |
| `backend/src/services/coordination.js` | `withLock`, `init`, `ping`, `shutdown`, `drain`, `resolveConfig` | `collabService.js`, `versionService.js`, `server.js` | Allowing fallback to unlocked execution when Redis is down causes split-brain document corruption. Removing `safePublisher` proxy crashes Node on unhandled Redis pub rejections. |
| `backend/src/services/fencing.js` | `acquire`, `assertHolder`, `guardedUpdate`, `FenceLostError` | `coordination.js`, `collabService.js`, `versionRoutes.js` | Weakening `WRITE_CONCERN` or skipping `assertHolder` allows paused processes to overwrite newer edits or stale epochs. |
| `backend/src/services/sessions.js` | `create`, `rotate`, `endAll`, `csrfOk`, `readCookie`, `clearCookie` | `authRoutes.js`, `middleware/auth.js` | Removing `csrfOk` opens cookie refresh/logout to CSRF; removing `REFRESH_GRACE_MS` breaks multi-tab concurrent refreshes. |
| `frontend/src/lib/collabSession.js` | `CollabSession` | `TextEditor.js`, `collab.test.js` | Incrementing `generation` incorrectly causes stale socket acks after reconnect/reset to corrupt `inflight` count or `Epoch`. |
| `frontend/src/lib/yQuill.js` | `bindQuill`, `contentOf`, `applyRemote`, `BINDING`, `REMOTE` | `TextEditor.js`, `collabSession.js`, `collab.test.js` | Removing `applying` guard or `BINDING`/`REMOTE` origin checks causes infinite update echo loops between Quill and Yjs. |
| `frontend/src/components/EditorToolbar.js` | `memo(EditorToolbar)` | `TextEditor.js` | Removing `React.memo` causes React re-renders to overwrite the DOM pickers Quill constructs inside `toolbarRef`, breaking dropdowns/formatting. |
| `backend/src/models/Comment.js` | `Comment` Mongoose model | `commentRoutes.js`, `documentRoutes.js` | Removing `ref: "User"` from `replies.userId` causes `.populate("replies.userId")` to return raw IDs on real MongoDB ("Unknown user" bug documented in `FINAL_PRODUCT_AUDIT.md`). |

---

## 3. Where-to-Add-X Developer Guide

| Task | Exact Target Location(s) |
|---|---|
| **Add a new React UI modal or toolbar widget** | `frontend/src/components/` (create component + `styles/*.module.css`), import into `TextEditor.js` or `DocumentsDashboard.js`, reuse `components/ui/Dialog.js` or `Menu.js`. |
| **Add a new Quill formatting option** | `frontend/src/components/EditorToolbar.js` (DOM button/select), `backend/src/services/deltaConverters.js` (HTML/Markdown mapping), `backend/src/routes/exportRoutes.js` (DOCX mapping). |
| **Add a new backend REST route** | Create/update router in `backend/src/routes/`, mount in `backend/src/server.js` (with `limiter(...)` if write/sensitive), apply `requireAuth` + `withDocumentAccess(need)`. |
| **Add a new Socket.IO event** | `backend/src/sockets/collaborationSocket.js` (inside `io.on("connection")`, add `TokenBucket` if high-frequency, check `socket.data.documentId` + `getDocumentAccess`), wire client in `frontend/src/lib/collabSession.js` or `TextEditor.js`. |
| **Add a new Mongoose field / model** | `backend/src/models/`, update `backend/test/helpers/fakeModels.js` if unit tests mock it, add integration test in `backend/test/integration/`. |
| **Add frontend unit tests** | `frontend/src/__tests__/*.test.js` (note `setupTests.js` provides `webcrypto`). |
| **Add backend unit / integration tests** | Unit: `backend/test/*.test.js` (using `helpers/fakeModels.js`); Real DB/Redis: `backend/test/integration/*.test.js`. |
| **Modify production CSP / security headers** | `frontend/scripts/gen-csp.js` and `frontend/security-headers.inc` (for static SPA Nginx) and `backend/src/server.js` (`helmet` config for API). |

---

## Cross-References
- Previous: [Chapter 04 — Complete System Architecture](docs/engineering-handbook/04-system-architecture.md)
- Next: [Chapter 06 — Complete Frontend Internals](docs/engineering-handbook/06-frontend-internals.md)
- Complete Index: [references/source-file-index.md](docs/engineering-handbook/references/source-file-index.md)

---

# Chapter 06 — Complete Frontend Internals

## 1. Component Hierarchy Diagram

![Frontend React Component Hierarchy](docs/engineering-handbook/diagrams/rendered/03-frontend-component-hierarchy.png)

*Source: [diagrams/mermaid/03-frontend-component-hierarchy.mmd](docs/engineering-handbook/diagrams/mermaid/03-frontend-component-hierarchy.mmd)*

---

## 2. Entry Point & Routing (`index.js`, `App.js`)

1. **`frontend/src/index.js`**: Calls `createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>)` and imports `./styles.css`.
2. **`frontend/src/App.js`**: Wraps the app in `<AuthProvider>` → `<ToastProvider>` → `<Router>` (`BrowserRouter`), defining four routes:
   - `/login` → `<LoginPage />`
   - `/` → `<PrivateRoute><DocumentsDashboard /></PrivateRoute>`
   - `/documents/new` → `<PrivateRoute><NewDocument /></PrivateRoute>`
   - `/documents/:id` → `<PrivateRoute><EditorRoute /></PrivateRoute>`
   - `*` → `<Navigate to="/" replace />`
3. **Key Architectural Detail (`EditorRoute`)**:
   ```jsx
   function EditorRoute() {
     const { id } = useParams()
     return <TextEditor key={id} />
   }
   ```
   Using `key={id}` forces React to **completely unmount and remount `TextEditor`** whenever the user navigates between documents via the sidebar (`AppSidebar`), guaranteeing Quill instances, Socket.IO listeners, `CollabSession`, and timers never leak from one document to another.
4. **`NewDocument`**: Uses `const started = useRef(false)` so React 18 `StrictMode` double-invocation in development does not create two duplicate documents on `POST /documents`.

---

## 3. Authentication & HTTP Client (`AuthContext.js`, `LoginPage.js`, `lib/api.js`)

### `AuthContext.js`
- **State Owned**: `user`, `token` (boolean-like gate for effects; the *live* rotating token is stored in `lib/api.js` module variable `liveToken`), `loading`.
- **Cross-Tab Serialization**: Uses `navigator.locks.request("ode-refresh", fn)` (`withLock`) so two tabs refreshing at the same time serialize when supported by the browser.
- **Refresh Scheduling**: On `apply(data)`, sets `liveToken`, updates `user` & `token`, and schedules a proactive renewal timer at `Math.max(5000, ((data.expiresIn || 900) * 0.8) * 1000)` (at 80% of 15 min = 12 minutes).
- **Pre-Phase-6 Migration**: On mount, `refresh()` checks `localStorage.getItem("ode_auth")`; if a legacy JWT is found, it sends `Authorization: Bearer <legacy>` once to `POST /auth/refresh` (which exchanges it for an `HttpOnly` cookie session) and immediately deletes `ode_auth` from `localStorage`.

### `LoginPage.js`
- **`useGoogleButton(containerRef, onCredential)`**: Polls every 100 ms (up to 10 s / 100 tries) for `window.google.accounts`. Once loaded, `setup()` fetches a single-use nonce via `POST /auth/nonce`, awaits completion, calls `window.google.accounts.id.initialize(...)`, then calls `renderButton(...)`. A 1.5 s check detects if `containerRef.current.children.length === 0` (blocked by AdBlocker / Brave Shields / unauthorized origin) and displays an actionable notice (`state === "blocked"`).

### `lib/api.js`
- `api(apiBaseUrl, token, path, opts)` wraps `fetch`: injects `Authorization: Bearer ${liveToken || token}`, handles `204 No Content`, parses JSON errors into `ApiError(message, status)`, and **on `401`** calls `refresher()` once and retries the request transparently with the refreshed `liveToken`.
- `downloadFile(...)` parses `Content-Disposition: filename*=UTF-8''...`, creates an `ObjectURL` blob download link, clicks it, and revokes the URL after 1000 ms.

---

## 4. Document Library (`DocumentsDashboard.js`, `hooks/useDocuments.js`, `AppSidebar.js`)

- **`useDocuments.js`**: Fetches `GET /documents` (which omits `content` for fast payloads), exposes `remove`, `rename`, `setStar` (optimistic update with automatic rollback on error), and `duplicate` (prepends returned copy).
- **`DocumentsDashboard.js`**:
  - Owns `filter` (`all | starred | owned | shared`), `query`, `view` (`grid | list` persisted in `ode_view`), `sort` (`updated | title | created` persisted in `ode_sort`), `drawer` (mobile sidebar), `toDelete`, and per-card `busy` map preventing double-clicks on star/duplicate.
  - Computes `counts` and `visible` via `useMemo`.
  - Renders skeleton cards during loading, retryable error state, context-aware empty states, and `ConfirmDialog` before `DELETE /documents/:id`.

---

## 5. Master Editor Internals (`TextEditor.js` — 1,275 lines)

`TextEditor.js` orchestrates 7 subsystems simultaneously:

1. **Quill Mount & Isolation (`lines 283-334`)**:
   - Captures `pristineToolbar` HTML before instantiating `new Quill(container, { theme: "snow", modules: { toolbar, cursors: true, history: { delay: 800, maxStack: 200, userOnly: true } } })`.
   - Starts disabled (`q.disable()`) until document load + `CollabSession` sync complete.
   - Cleanup restores DOM cleanly (required for React 18 StrictMode double-mount).
   - Custom `imageHandler` reads files <= 2.5 MB (`MAX_IMAGE_BYTES`) as base64 Data URIs via `FileReader` and embeds them via `q.insertEmbed`.
   - `EditorToolbar.js` uses `export default memo(EditorToolbar)` so React never reconciles Quill's mutated toolbar DOM.
2. **Document Load & Draft Classification (`lines 340-384`)**:
   - Fetches `GET /documents/:id` with `AbortController`.
   - Populates initial Quill content silently (`quill.setContents(content, "silent")`), records `epochRef`, `ackedHashRef`, and `ackedContentRef`.
   - For editors (`owner`/`editor`), runs `pruneDrafts()`, `loadDraft(id)`, and `classifyDraft(...)` — offering `RecoveryDialog` if a recoverable or stale draft exists.
3. **Realtime Socket + `CollabSession` (`lines 390-583`)**:
   - Connects Socket.IO with `transports: ["websocket"]` and dynamic `auth: (cb) => cb({ token: getLiveToken() || token })` so reconnects always use the latest rotated access JWT.
   - Registers custom `retryLater()` timer because Socket.IO does not auto-reconnect after server-initiated `io server disconnect` or `connect_error` middleware rejection.
   - Listens for `document-restored`, `role-changed`, `access-revoked`, `document-deleted`, `comments-changed`, `users-present`, `user-typing`, `cursor-update`, `cursor-remove`.
   - Attaches `beforeunload` handler calling `finalFlushRef.current(quill)` to save an emergency `localStorage` draft and call `session.sendNow()`.
4. **Owner-Only Title Auto-Save (`lines 589-602`)**:
   - Debounces `PATCH /documents/:id` by 600 ms when `titleDirtyRef.current && role === "owner"`, updating the sidebar list via `rename(id, title)`.
5. **Live Comment Anchors (`lines 604-640`, `810-880`)**:
   - Re-computes `withLivePositions(comments, collabRef.current)` when `comments`, `collabReady`, or `anchorTick` (throttled every 250 ms on `ydoc` `"update"`) change.
   - On clicking a comment (`focusComment`), resolves positions synchronously against `collabRef.current` (avoiding the 250 ms memo lag), selects the range, scrolls into view, and flashes `comment-flash` via CSS Custom Highlight API for 1600 ms.
6. **A4 Page Rhythm & ResizeObserver (`lines 199-205, 668-696`)**:
   - Measures canvas width via `ResizeObserver`; switches automatically from `pages` to `flow` below `PAGES_MIN_WIDTH` (880 px).
   - Computes whole-number pages (`PAGE_HEIGHT = 1056` px [11 inches at 96 dpi, US Letter height, styled as "A4-style page rhythm" in the comment], `GAP = 32`, `UNIT = 1088`) on `text-change` and `resize` so the page background repeats seamlessly. (Note: exported PDFs in `pdfRenderCore.js` explicitly use `format: "A4"`.)
   - Note on draft merge base sizing: on initial load (`line 359`), `ackedContentRef` checks `JSON.stringify(content).length < MAX_BASE_LENGTH` (`200,000`), whereas `markAcked()` (`lines 230-233`) checks `q.getLength() < MAX_HASH_LENGTH` (`500,000`) and `q.getLength() < MAX_BASE_LENGTH` (`200,000`).
7. **Word/Character Counts & Shortcuts (`lines 642-666, 892-910`)**:
   - Throttles word/char calculation by 200 ms; binds `Cmd/Ctrl+S` (flush), `Cmd/Ctrl+F` (FindReplaceBar), `Cmd/Ctrl+/` (Shortcuts dialog).

---

## 6. Subcomponents & Accessibility (`components/`, `components/ui/`)

- **`EditorStatus.js`**: Displays unified status pill with precedence: `Read-only > Offline/Connecting > Error (+ Retry button) > Saving > Unsaved > Saved`. Uses `role="status"` and `aria-live="polite"`.
- **`FindReplaceBar.js` + `lib/rangeHighlight.js`**: Searches `indexedText(quill)` (mapping embeds to `\u0000` so string indices match Quill offsets!), paints `find-match` and `find-current` via `CSS.highlights` without mutating Quill's DOM, and preserves inline formatting (`inlineFormatAt`) on `Replace` / `Replace All` (iterating matches in reverse so earlier indices stay valid).
- **`SidePanel.js` + `HistoryPanel.js` + `VersionViewer.js`**:
  - `Outline`: Scans Quill Delta ops (250 ms debounce) for `header` attributes and jumps smoothly on click.
  - `Comments`: Supports open/resolved filter (`Show resolved (n)`), inline `CommentCard` reply box (`Cmd/Ctrl+Enter`), resolve/re-open, and inline delete confirmation (shown only to author or document owner).
  - `HistoryPanel` & `VersionViewer`: Keyset-paginated (`?before=<versionNumber>`), read-only Quill preview, word-level Diff tab (`Previous -> This` or `This -> Current`), and two-step `ConfirmDialog` before `restoreVersion`.
- **`ui/Dialog.js` & `ui/Menu.js`**: Full WAI-ARIA compliance — focus trapping (`Tab`/`Shift+Tab`), `Escape` to close, focus restoration to the opener element on unmount, arrow-key menu navigation, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
- **CSS Architecture (`styles/tokens.css`, `styles/editor.css`, `*.module.css`)**: All colors/radii/surfaces are CSS custom properties; switching `[data-page="paper"]` on `<html>` flips `--page-bg`, `--page-fg`, and `--page-border` instantaneously without touching React component state in the canvas.

---

## Cross-References
- Previous: [Chapter 05 — Complete Folder & File Structure](docs/engineering-handbook/05-folder-structure.md)
- Next: [Chapter 07 — Core Algorithms & Implementation](docs/engineering-handbook/07-core-algorithms.md)

---

# Chapter 07 — Core Algorithms & Distributed Systems Mechanics

This chapter teaches every complex algorithm and distributed-systems mechanism in **Docs / ODE** using a structured 10-part learning framework designed for independent mastery:
**Simple explanation → Why necessary → Real-world analogy → Technical explanation → Actual project implementation → Step-by-step execution → Diagram → Worked example → Common mistakes → Interview explanation.**

---

## 1. Yjs CRDT Synchronization & Idempotent Log Compaction

### 1.1 Simple Explanation
Yjs lets two or more people type in the same document at the same time—even while offline—and automatically merges everyone's text into the exact same final document without anyone overwriting someone else's words.

### 1.2 Why This Concept Is Necessary
In a naive editor where clients send full text (`PUT /documents/:id`), if Alice adds a header at the top and Bob fixes a typo at the bottom simultaneously, whoever saves second wipes out the other person's change. Even sending character indices (`insert "hi" at index 5`) breaks if Alice inserts 3 characters before index 5 while Bob's message is in flight.

### 1.3 Real-World Analogy
Imagine two editors marking up copies of the same printed manuscript using numbered sticky notes tied to *specific existing letters* ("insert 'very ' right after Alice's 4th letter 'g'"), rather than page/line numbers. When they meet, they can apply each other's sticky notes in *any* order and always end up with the exact same manuscript.

### 1.4 Technical Explanation
Yjs implements a **State-Based / Operation-Based Sequence CRDT** (the YATA algorithm). Every character or formatting attribute inside `Y.Text` is an immutable **Item** identified globally by `(clientID, clock)` with pointers to its left and right neighbors at insertion time.
- **Commutativity & Idempotence**: Applying updates `U1` then `U2` produces the identical `Y.Doc` as `U2` then `U1`, and applying `U1` twice is a no-op (`Y.applyUpdate`).
- **State Vectors**: A map `{ clientID -> nextExpectedClock }` (`Y.encodeStateVector(ydoc)`). Diffing two state vectors via `Y.encodeStateAsUpdate(ydoc, remoteStateVector)` transmits *only* the missing operations.

### 1.5 Actual Project Implementation
- **Client**: `frontend/src/lib/collabSession.js` (`CollabSession`: `sync()`, `_local()`, `_flushOutbox()`, `_onRemote`) and `frontend/src/lib/yQuill.js` (`bindQuill`, `applyRemote`).
- **Server**: `backend/src/services/collabService.js` (`loadRoom()`, `sync()`, `applyClientUpdate()`, `compactLocked()`, `seedDelta()`).

### 1.6 Step-by-Step Execution
1. **Local Edit**: `yQuill` translates Quill Delta into `ytext.applyDelta(delta.ops)` (`BINDING` origin). `CollabSession` pushes binary update bytes into `outbox` and batches for `30 ms` (`BATCH_MS`).
2. **Server Persistence**: `collabService.applyClientUpdate` acquires the document lock, loads/catches up `room.ydoc` from `CollabUpdate`, applies the binary update (`"remote"` origin), checks `changed || pending` (to skip duplicate replays), persists to MongoDB `CollabUpdate`, and returns `{ ok: true, relay: true }`.
3. **Reconnect Sync (`yjs-sync`)**: Client sends `Y.encodeStateVector(this.ydoc)`. Server calls `Y.encodeStateAsUpdate(room.ydoc, sv)` and sends back missing server updates + server's `stateVector`. Client applies server updates (`REMOTE` origin) and computes `missing = Y.encodeStateAsUpdate(this.ydoc, res.stateVector)`. If `missing.length > 2` (empty update is 2 bytes), client pushes `missing` back via `yjs-update`.
4. **Compaction (`compactLocked`)**: When `room.rows >= COLLAB_COMPACT_EVERY` (`100`) or when all editors leave across the cluster (`release(..., { clusterEmpty: true })`), the server calls `Y.mergeUpdates(rows)` into a single row at `seq = previousSeq + 1`, inserts it under `assertHolder`, and deletes the old rows.

### 1.7 Diagram
![Live Collaborative Edit & Yjs Persistence Pipeline](docs/engineering-handbook/diagrams/rendered/06-realtime-collab-pipeline.png)

### 1.8 Worked Example
- Initial text: `"hi\n"` (server seed `(client=S, clock=0..2)`).
- Alice (offline) inserts `"!"` after `'i'` → `(client=A, clock=0)`, local text `"hi!\n"`, state vector `{ S:3, A:1 }`.
- Bob (online) inserts `"Oh "` at index 0 → `(client=B, clock=0..2)`, server text `"Oh hi\n"`, state vector `{ S:3, B:3 }`.
- Alice reconnects and sends `{ S:3, A:1 }` in `yjs-sync`. Server returns only `{ B:0..2 }` (`"Oh "`) + server SV `{ S:3, B:3 }`. Alice applies `"Oh "`, computes `missing = { A:0 }` (`"!"`), and sends it. Both converge to `"Oh hi!\n"`.

### 1.9 Common Mistakes
- **Forgetting Quill's trailing `\n`**: `seedDelta()` (`collabService.js:45-53`) appends `\n` if missing, and `ytext.applyDelta(ops)` keeps default `sanitize: true` so `Y.Text` and Quill indices match 1:1.
- **Forgetting `Buffer.from(v.buffer, v.byteOffset, v.byteLength)`**: `asBytes()` (`collaborationSocket.js:23-29`) slices exact bounds; reading `v.buffer` directly corrupts sliced views.
- **Deleting old `CollabUpdate` rows before inserting the compacted row**: `compactLocked()` inserts first and deletes only after `assertHolder(..., "compact-commit")`.

### 1.10 Interview Explanation
"We use Yjs `Y.Text` paired directly with Quill 2 Deltas (`yQuill.js` is just 53 lines). Clients batch edits for 30 ms and sync via compact state vectors on reconnect (`yjs-sync`), skipping empty 2-byte diffs. On the server, updates are written idempotently to an append-only `CollabUpdate` log and compacted every 100 updates via `Y.mergeUpdates`—inserting the merged snapshot before deleting old rows so crashes leave redundant idempotent data rather than data loss."

---

## 2. Three-Way Operational Transformation (OT) for Offline Draft Rebasing

### 2.1 Simple Explanation
When you edit offline, close the browser, and reopen it later *after* teammates edited the same document, three-way rebasing automatically slides your offline edits into the right spots on top of your teammates' newer text instead of overwriting their work.

### 2.2 Why This Concept Is Necessary
While a tab stays open, `Y.Doc` in RAM holds CRDT item IDs and merges automatically. Once the tab closes, `localStorage` only saves plain Quill Delta JSON (`{ ops: [...] }`), which has **no Yjs CRDT clocks or item IDs**. Applying `current.diff(draft)` directly would erase teammates' newer edits.

### 2.3 Real-World Analogy
You download v1 of a recipe, cross out "salt" and write "sea salt" offline. Meanwhile, your co-chef adds a new "Prep" paragraph at the top of the recipe (v2). Instead of replacing v2 with your v1 copy (deleting the Prep paragraph), a smart assistant looks at what *you* changed relative to v1 and applies only that change at the shifted line in v2.

### 2.4 Technical Explanation
Operational Transformation (`Delta.transform(otherDelta, priority)`) shifts positional `retain`/`insert`/`delete` operations in `mine = base.diff(draft)` against concurrent operations in `theirs = base.diff(current)`. Setting `priority = true` resolves same-index ties cleanly so `current.compose(theirs.transform(mine, true))` integrates both diffs.

### 2.5 Actual Project Implementation
- `frontend/src/lib/drafts.js`: `saveDraft`, `hashContent` (canonical key-sorted JSON + FNV-1a 32-bit hash), `classifyDraft`, and `rebaseDraft(Delta, baseOps, draftOps, currentOps)`.
- `frontend/src/TextEditor.js`: `writeDraftNow` (throttled `400 ms`), `markAcked` (`lines 224-234`), `recoverDraft` (`lines 721-756`).

### 2.6 Step-by-Step Execution
1. Every time `CollabSession` confirms idle (`markAcked`), `TextEditor` clears `ode_draft_v1:<id>`, hashes content (`MAX_HASH_LENGTH = 500,000` chars), and saves `ackedContentRef` if `< MAX_BASE_LENGTH` (`200,000` chars).
2. On unsaved changes, `writeDraftNow` saves `{ content, baseHash, baseContent, epoch, savedAt }` to `localStorage`.
3. On document reopen (`TextEditor.js:365-368`), `classifyDraft(found, serverDoc)` checks:
   - `identical` → clear draft.
   - `draft.epoch !== server.restoreCount` → `stale` (`reason: "restored"`).
   - `hashContent(server.content) === draft.baseHash` → `recover` (safe fast-forward).
   - Otherwise → `stale` (`reason: "newer-server"`).
4. If the user clicks **"Merge my changes"** in `RecoveryDialog`: `TextEditor.js:734` creates a safety checkpoint (`POST /versions`), then computes `rebaseDraft(Delta, base.ops, draft.ops, current.ops)` and applies it via `q.updateContents(change, "user")` so it travels over Yjs to all collaborators.

### 2.7 Diagram
![Offline Editing, Reconnect Sync & Draft Recovery](docs/engineering-handbook/diagrams/rendered/08-offline-sync-and-recovery.png)

### 2.8 Worked Example
- `base`: `"Hello world\n"`
- `draft` (your offline tab): `"Hello brave world\n"` → `mine = retain(6).insert("brave ")`
- `current` (teammate saved): `"Hi! Hello world\n"` → `theirs = insert("Hi! ")`
- `theirs.transform(mine, true)` shifts `retain(6)` by `+4` → `retain(10).insert("brave ")`.
- Applying to `current` produces `"Hi! Hello brave world\n"`.

### 2.9 Common Mistakes
- **Hashing uncanonical JSON**: `{ bold: true, italic: true }` vs `{ italic: true, bold: true }` would falsely look `stale` without `canonical()` sorting keys (`drafts.js:80-84`).
- **Auto-applying stale drafts silently**: ODE locks the editor and requires explicit confirmation in `RecoveryDialog` (`dismissible={false}`), saving a checkpoint first.

### 2.10 Interview Explanation
"While live tabs use Yjs CRDTs, closed-tab `localStorage` drafts store plain Quill Delta JSON alongside an FNV-1a hash and optional `baseContent` of the last server-confirmed state. On reopen, `classifyDraft` detects if the server moved ahead; if so, `rebaseDraft` runs 3-way OT (`theirs.transform(mine, true)`) after saving a safety checkpoint so the user's offline edits merge cleanly onto teammates' work."

---

## 3. Durable Comment Anchors (`Y.RelativePosition`) & Cross-Epoch Re-Anchoring

### 3.1 Simple Explanation
Comments stay pinned to the exact phrase you highlighted even while other people insert or delete paragraphs above it—and if someone restores an older version of the document, the server finds the quoted phrase again so comments aren't lost.

### 3.2 Why This Concept Is Necessary
Storing `{ index: 120, length: 10 }` breaks immediately when another user types 5 characters at index 10: the comment highlight drifts to the wrong words.

### 3.3 Real-World Analogy
Instead of writing "the 5th word on page 2" (which breaks if a paragraph is added on page 1), you clip physical tags onto the *first* letter and *last* letter of the word itself. Wherever that word moves on the page, the two tags move with it.

### 3.4 Technical Explanation
`Y.createRelativePositionFromTypeIndex(ytext, index, assoc)` encodes a reference to the underlying CRDT item ID rather than an integer offset:
- `start` uses `assoc = 0` (sticks to the character *at* `index`: insertions right before `index` push `start` right, staying outside the comment).
- `end` uses `assoc = -1` (sticks to the character *before* `index + length`: insertions right after `end` stay outside, while insertions *inside* `[start, end)` expand the range).
- Because image embeds take **1 index unit** in Quill and `Y.Text` while `ytext.toString()` omits them, `indexText()` (`collabService.js:450-453`) maps non-string inserts to `\uFFFC` (`EMBED`) so indices never drift after images.

### 3.5 Actual Project Implementation
- `frontend/src/lib/commentAnchor.js`: `makeAnchor`, `resolveAnchor`, `withLivePositions`.
- `backend/src/routes/commentRoutes.js` & `backend/src/services/collabService.js:419-534`: `validRelative`, `resolveComments`, `anchorForRange`, `findQuote`.

### 3.6 Step-by-Step Execution
1. User selects text `[index, length]` and submits comment. `TextEditor.js:824` computes `makeAnchor(ytext, epoch, index, length)` and `quote` from the user's local `Y.Doc`.
2. `POST /comments` validates base64 round-trip (`validRelative`) and verifies `sent.epoch === currentEpoch` (returning `409` if a restore happened meanwhile).
3. On `GET /comments/:documentId` (`collabService.resolveComments`):
   - **Same epoch**: Resolves `start` (`a`) and `end` (`b`) via `Y.createAbsolutePositionFromRelativePosition`. If `b > a`, returns `{ position: { index: a, length: b - a }, orphaned: false }`. If `b <= a` or `null`, marks `orphaned: true` while keeping `quote`.
   - **Different epoch (post-restore)**: Calls `findQuote(indexText, c.quote, stored.index)` to locate the closest match, builds a fresh-epoch anchor (`anchorForRange`), and persists the upgrade to MongoDB.
4. In the browser, `TextEditor.js:619-640` throttles `withLivePositions` every `250 ms` on `ydoc` `"update"` and resolves synchronously in `focusComment()` (`line 873`) so clicking a comment right after a remote edit jumps to the exact live position.

### 3.7 Diagram
![Durable Comment Anchor & Epoch Re-Anchoring Lifecycle](docs/engineering-handbook/diagrams/rendered/09-comment-anchor-lifecycle.png)

### 3.8 Worked Example
- Document: `"alpha BETA gamma\n"`, user selects `"BETA"` (`index=6, length=4`).
- `start` binds to `'B'` (`assoc=0`); `end` binds to `'A'` (`assoc=-1`).
- Collaborator inserts `"0123 "` at `0`, another types `"xx"` inside `"BETA"`, another types `"<<"` right after `'A'`.
- Result: `start` resolves to `11`, `end` resolves to `17` → `"BExxTA"`, keeping edge insertions (`">>"`, `"<<"`) outside!

### 3.9 Common Mistakes
- **Using `assoc = 0` for `end`**: Causes typing immediately *after* the commented word to swallow new text into the comment.
- **Using `ytext.toString().slice()` instead of `indexText(ytext)`**: Causes off-by-N drift whenever images appear before a comment.
- **Computing the anchor on the server from raw integers**: Races with concurrent edits while the user is typing their comment in the sidebar.

### 3.10 Interview Explanation
"Comments anchor to Yjs `RelativePosition`s (`assoc=0` at start, `assoc=-1` at end) captured from the author's local `Y.Doc` at selection time and validated server-side. Embeds are normalized to `\uFFFC` so Quill and Yjs indices align 1:1. Across version restores (new `Y.Doc` epochs), the server re-anchors comments automatically via closest-occurrence `quote` matching (`findQuote`), marking deleted spans as `orphaned` without ever deleting thread history."

---

## 4. Distributed Locking & Durable MongoDB Fencing Tokens

### 4.1 Simple Explanation
When multiple backend servers share the same documents, only one server at a time should append to a document's edit log. Redis gives servers a fast "talking stick" (lock), while MongoDB checks a permanent serial number (`collabFence`) so a server that froze and lost the talking stick can never accidentally write out of turn.

### 4.2 Why This Concept Is Necessary
A Redis lease (`SET NX PX 15000`) is **advisory**, not absolute truth:
1. **Process Pause**: Node can pause (GC, CPU starvation) for 16 seconds right before `CollabUpdate.create`. Its Redis lock expires, Server B acquires the lock and writes, and then Server A wakes up and writes stale state.
2. **Redis Failover**: Redis replication is asynchronous; a promoted Redis replica can lose the lock key immediately and hand a fresh lock to Server B while Server A is still working (`sentinelPremise.test.js`).

### 4.3 Real-World Analogy
Think of a hotel room keycard (Redis lease) vs. the front desk's master key ledger (MongoDB `collabFence`). Even if a guest copied an old keycard before checkout or the keycard machine rebooted, the door lock itself advances its internal generation counter (`collabFence`) whenever a new guest checks in—instantly rejecting every older keycard.

### 4.4 Technical Explanation
ODE implements Martin Kleppmann's **fencing token** pattern across three layers:
1. **Local Queue (`coordination.js` `local` Map)**: Serializes coroutines inside the same Node process with zero Redis RTTs.
2. **Redis Lease (`acquireRemote`)**: `SET ode:lock:<id> <16B-token> NX PX 15000`, renewed every `TTL / 3` (`5 s`) via Lua compare-and-expire, released via Lua compare-and-delete (`RELEASE`). If Redis is configured and unreachable (`disableOfflineQueue: true`), locking **fails closed** immediately.
3. **MongoDB Durable Fencing (`fencing.js` + `lockContext.js`)**: Right after winning the Redis lease, `fencing.acquire()` runs `Document.findOneAndUpdate({ _id }, { $inc: { collabFence: 1 } }, { writeConcern: { w: "majority" } })` and stores `{ fence, enforced: true }` in Node's `AsyncLocalStorage` (`lockContext`). Every write is conditional on `collabFence == mine` and `restoreCount == epoch`, backed by a second fence: the partial unique index `{ documentId: 1, epoch: 1, seq: 1 }` on `CollabUpdate`.

### 4.5 Actual Project Implementation
- `backend/src/services/coordination.js`: `withLock`, `withRemote`, `acquireRemote`, `connectStandalone`, `connectSentinel`, `supervise`, `drain`, `shutdown`.
- `backend/src/services/fencing.js`: `acquire`, `holder`, `assertHolder`, `guardedUpdate`, `FenceLostError`.
- `backend/src/services/lockContext.js`: `AsyncLocalStorage` propagation.
- `backend/src/services/collabService.js:272-296`: Claim-Insert-Commit sequence.

### 4.6 Step-by-Step Execution
1. Caller invokes `coordination.withLock(docId, fn)`.
2. Local queue awaits previous promise for `docId`.
3. `acquireRemote` obtains Redis `ode:lock:<docId>` with random 16-byte token.
4. `fencing.acquire(docId)` atomically increments `Document.collabFence` (`w: "majority"`).
5. `lockContext.run(docId, lock, fn)` executes `fn(lock)` with `fence` bound in `AsyncLocalStorage`.
6. Inside `applyClientUpdate`:
   - `assertHolder(..., "append-claim", { durable: false })` (`w: 1`) verifies `collabFence == mine && restoreCount == epoch` and sets `$max: { collabHeadSeq: seq }`.
   - `CollabUpdate.create({ documentId, epoch, seq, update })` inserts under unique `{ documentId, epoch, seq }`.
   - `assertHolder(..., "append-commit")` (`w: "majority"`) verifies ownership survived until *after* the insert.
7. If `FENCE_LOST` or `E11000` occurs: `discardRoom(docId)` clears memory; `discardDeadEpochRow()` deletes the row if the epoch moved; otherwise `keptRow = true` sets `relay: true` so peers still receive the valid idempotent row while the sender gets `{ ok: false, code: "persist" }` and recovers cleanly via `sync()`.

### 4.7 Diagram
![Distributed Lock & Two-Layer MongoDB Fencing Flow](docs/engineering-handbook/diagrams/rendered/07-fencing-and-lock-flow.png)

### 4.8 Worked Example
1. Backend 0 acquires Redis lock + `collabFence = 5`, claims `seq = 12`, then receives `SIGSTOP` (`fencing.test.js` H4).
2. Redis lock key vanishes (simulating failover); Backend 1 acquires lock + `collabFence = 6` and reads `seq = 11`.
3. Backend 0 wakes (`SIGCONT`) and tries `CollabUpdate.create(seq=12)` or `append-commit`: `assertHolder` matches `0` documents (`collabFence` 5 != 6) → throws `FenceLostError` → Backend 0 discards its room and refuses the ACK!

### 4.9 Common Mistakes
- **Trusting `lock.lost` boolean alone**: Redis renewal timers may not fire during a CPU freeze, so `lock.lost` (`coordination.js:101`) is only an early exit; MongoDB `assertHolder` is the true authority (`collabService.js:275`).
- **Falling back to unlocked execution when Redis is down**: Causes silent split-brain; ODE fails closed (`coordination.js:111,187`).
- **Running `assertHolder` as a `findOne` read**: A read can hit a stale deposed primary; `$max: { collabHeadSeq: seq }` forces an atomic conditional write (`fencing.js:69-81`).

### 4.10 Interview Explanation
"Redis `SET NX PX` only provides mutual exclusion in the common case—a GC pause or async Redis failover can violate it. So right after winning the Redis lease, our backend increments a monotonic `collabFence` counter in MongoDB (`w: 'majority'`) stored in `AsyncLocalStorage`. Every `CollabUpdate` append executes Claim (`w:1`) → Insert (under unique `{documentId, epoch, seq}`) → Commit (`w:'majority'`), rejecting any stale holder atomically with `FENCE_LOST`."

---

## 5. Append-Only Log Persistence, Lazy Materialization & Epoch Isolation

### 5.1 Simple Explanation
Instead of rewriting the entire document JSON on every keystroke, the server quickly appends tiny binary edits to a log (`CollabUpdate`), updates the full readable document (`Document.content`) lazily once per second (or on demand), and increments an epoch counter (`restoreCount`) whenever an old version is restored so old edits never leak back.

### 5.2 Why This Concept Is Necessary
1. Rewriting multi-megabyte `Document.content` JSON + word counts on every 30 ms edit batch saturates MongoDB I/O.
2. When restoring version 2 over version 10, an offline user still holding edits from version 10 cannot simply merge their CRDT operations—doing so would resurrect deleted paragraphs from version 10!

### 5.3 Real-World Analogy
An accountant writes every transaction immediately into a sequential ledger book (`CollabUpdate`), updates the summary balance sheet (`Document.content`) once a minute or whenever an auditor asks for a report (`flush`), and if the company rolls back to last quarter's audit (`restore`), opens a brand-new ledger volume (`epoch + 1`) so old receipts aren't mixed into the new volume.

### 5.4 Technical Explanation
- **Durability**: `config/db.js` enforces `{ w: "majority", journal: true, readConcernLevel: "majority" }` so acknowledged writes survive `SIGKILL` of the MongoDB primary, and reads never observe uncommitted data from a soon-to-be-deposed primary.
- **Materialization Guard**: `materialize()` updates `Document.content`, `snippet`, `wordCount`, and `collabMaterializedSeq = room.seq` via `fencing.guardedUpdate` matching `{ collabMaterializedSeq: { $lt: room.seq }, restoreCount: epoch, collabFence: mine }`.
- **Epoch Transition**: `versionRoutes.js` `/restore` atomically sets `content` and `$inc: { restoreCount: 1 }` via `guardedUpdate`, calls `startEpochLocked` (`CollabUpdate.deleteMany({ epoch: { $lt: newEpoch } })`), and emits `"document-restored"`. Clients invoke `handleEpochChange` → `CollabSession.reset(newEpoch)` (destroying old `Y.Doc`).

### 5.5 Actual Project Implementation
- `backend/src/config/db.js`, `backend/src/models/CollabUpdate.js`, `backend/src/services/collabService.js`, `backend/src/routes/versionRoutes.js:154-221`, `frontend/src/TextEditor.js:249-272`.

### 5.6 Step-by-Step Execution
1. Edits write to `CollabUpdate` (`seq = 1, 2, ...`) and call `scheduleMaterialize(room)` (`1000 ms`).
2. When a REST reader (`GET /documents/:id`, `/export`, `/versions`) arrives, `withDocumentAccess` calls `collab.flush(id)`, which checks `CollabUpdate.findOne(...).sort({ seq: -1 }) > doc.collabMaterializedSeq` and materializes synchronously if behind.
3. On restore, `withLock` flushes pending edits, calls `autoSnapshot("pre-restore")`, atomically bumps `restoreCount` (`N -> N+1`), creates a `kind: "restore"` `Version`, deletes `< N+1` `CollabUpdate` rows, and broadcasts `"document-restored"`.

### 5.7 Diagram
![Version Restore & Collaboration Epoch Transition Sequence](docs/engineering-handbook/diagrams/rendered/10-version-restore-epoch-flow.png)

### 5.8 Worked Example
- Document is in `epoch = 0` with text `"v10\n"`. Alice goes offline with `"v10 + unsaved\n"`.
- Bob restores `"v1\n"` → `restoreCount` becomes `1`, `CollabUpdate` rows for `epoch 0` are deleted.
- Alice reconnects and sends `yjs-sync(epoch: 0)` → server sees `0 !== 1` and returns `{ ok: false, code: "stale", restoreCount: 1 }`.
- Alice's `handleEpochChange(1)` stashes `"v10 + unsaved\n"` into `localStorage`, creates a clean `Y.Doc` at `epoch = 1`, syncs `"v1\n"`, and lets Alice decide via `RecoveryDialog`.

### 5.9 Common Mistakes
- **Reusing `Y.Doc` across restores**: Re-merges pre-restore deletions/insertions back into the restored document.
- **Using `readConcern: "local"`**: Can read an uncommitted row on a deposed primary and false-ack a duplicate retry (`config/db.js:9-11`).

### 5.10 Interview Explanation
"We separate fast durable append (`CollabUpdate` with `w:'majority'`) from lazy view materialization (`Document.content` every 1 s, flushed synchronously on REST reads). Restoring a revision atomically increments `Document.restoreCount` (creating a new collaboration epoch), drops older log rows after snapshotting pre-restore state, and forces active clients onto a fresh `Y.Doc` so old edits can never corrupt the restored timeline."

---

## 6. Rotating Refresh Token Security & Theft Detection

### 6.1 Simple Explanation
Access tokens last only 15 minutes and live strictly in browser RAM (never `localStorage`). To keep you logged in, the browser holds a secret `HttpOnly` cookie that changes on every use—if a hacker ever copies and replays an old cookie, the server catches the duplicate and logs out that session everywhere.

### 6.2 Why This Concept Is Necessary
Long-lived JWTs in `localStorage` can be stolen by any XSS script and cannot be revoked cleanly. Static refresh cookies can be copied and used silently alongside the real user.

### 6.3 Real-World Analogy
Imagine a bank vault requiring a single-use paper ticket that is shredded and replaced with a new ticket on every visit. If two people ever show up with yesterday's ticket number, the bank immediately knows a copy was made and locks the vault until the owner re-verifies identity.

### 6.4 Technical Explanation
- **Cookie Scope**: `ode_rt` (prefixed `__Secure-` in prod/HTTPS) has `HttpOnly`, `Path=/auth`, `SameSite=Lax` (configurable), carrying `<32-hex sid>.<64-hex secret>`.
- **Hashed Storage & Atomic Rotation**: `Session` stores only `refreshHash = sha256(secret)` and `prevHash`. `sessions.rotate()` runs one atomic MongoDB aggregation pipeline `findOneAndUpdate`: matching `{ _id: sid, refreshHash: sha(secret), expiresAt: { $gt: now }, absoluteExpiresAt: { $gt: now } }` and setting `prevHash = "$refreshHash"`, `refreshHash = sha(next)`, `rotatedAt = now`.
- **Multi-Tab Race Grace vs. Theft**: Because browser tabs share one cookie jar, two tabs refreshing concurrently can present the just-rotated secret. `sessions.js:57-58` allows a `REFRESH_GRACE_MS` (`10 s`) window returning `409 { retry: true }` (`AuthContext` sleeps `800 ms` and retries). Replaying `prevHash` *after* 10 s atomically deletes the `Session` and invokes `io.endUserSessions(userId)` across all backend instances.

### 6.5 Actual Project Implementation
- `backend/src/services/sessions.js`, `backend/src/models/Session.js`, `backend/src/routes/authRoutes.js`, `backend/src/middleware/auth.js`, `frontend/src/AuthContext.js`, `frontend/src/lib/api.js`.

### 6.6 Step-by-Step Execution
1. `POST /auth/google` verifies Google ID token + `AuthNonce`, creates `Session`, sets `Set-Cookie`, returns 15 m access JWT stored in `api.js` `liveToken`.
2. Proactive timer (at 80% of 15 min = 12 min) or reactive `401` in `apiOnce()` calls `AuthContext.refresh()` under `navigator.locks("ode-refresh")`.
3. `POST /auth/refresh` verifies `csrfOk` (`X-ODE-CSRF: 1` + allowed `Origin`), executes atomic rotation, sets new cookie, returns new 15 m JWT.
4. `POST /auth/logout` clears cookie, increments `User.tokenVersion`, deletes all `Session` docs for `userId`, and closes every live WebSocket across all backend instances (`io.endUserSessions`).

### 6.7 Diagram
![Phase 6 HttpOnly Refresh Rotation & Theft Detection](docs/engineering-handbook/diagrams/rendered/12-session-security-flow.png)

### 6.8 Worked Example
- Tab A and Tab B both fire `/auth/refresh` with secret `S1` at `t = 0`.
- Tab A's atomic `findOneAndUpdate` swaps `refreshHash: hash(S1) -> hash(S2)`, `prevHash: hash(S1)`, sets cookie `S2`.
- Tab B hits `S1` at `t = 0.05 s`: `rotatedAt` is `< 10 s` ago → server returns `409 { retry: true }`. Tab B waits `800 ms` and sends the browser's updated cookie `S2` → succeeds (`200`, `S3`)!
- If an attacker replays `S1` at `t = 60 s`: `rotatedAt` > `10 s` → `Session.findOneAndDelete` destroys the session and disconnects all sockets!

### 6.9 Common Mistakes
- **Revoking immediately on any `prevHash` reuse without a grace window**: Breaks multi-tab applications (`sessions.test.js:71-77`).
- **Storing refreshed JWT in React state causing `useEffect` reconnect storms**: `AuthContext.js:30` uses `setToken(prev => prev || data.token)` while updating mutable `liveToken`.
- **Omitting `X-ODE-CSRF: 1`**: Would expose `/auth/refresh` to cross-site request forgery when `SameSite=None`.

### 6.10 Interview Explanation
"Access JWTs are 15-minute tokens kept strictly in JS memory (`liveToken`). Sessions live in `HttpOnly`, `Path=/auth` rotating refresh cookies backed by SHA-256 hashes in MongoDB. Rotation uses an atomic single-document `findOneAndUpdate` pipeline: a 10-second `prevHash` grace window handles benign multi-tab races with `409 retry`, while older replays trigger immediate session deletion and cluster-wide WebSocket eviction."

---

## 7. Supporting Algorithms: Word Diffing, Rate Limiting & Delta Converters

| Mechanism | Source | Algorithm & Guards | Complexity & Key Edge Cases |
|---|---|---|---|
| **Word-Level Version Diff** | `backend/src/services/diffService.js` | `diffWordsWithSpace(a, b, { timeout: 4000 })` over `plainText(delta)`. Pairs adjacent `delete` + `insert` with `replaced: true`. | Capped at `MAX_COMBINED_CHARS = 2,000,000` and `4000 ms` (`DiffTooLargeError` → `413`). Fast-path `a === b` check. |
| **Token Bucket Limiter** | `backend/src/utils/tokenBucket.js` | Lazy refill `min(capacity, tokens + dt * refillPerSec)` on `take()`. Returns `0` or exact `retryAfterMs`. | $O(1)$ per check. `connectBuckets` capped at `5000` entries via FIFO eviction (`collaborationSocket.js:63`). |
| **Delta Converters** | `backend/src/services/deltaConverters.js` | `toLines(delta)` splits `\n`, preserves `{ image }` and unknown `{ embed }`. Escapes HTML, restricts URLs (`https:\|mailto:\|data:image/`), whitelists CSS colors, tracks `listStack` up to indent depth 8. | $O(\text{ops})$ linear pass. `safeFilename` strips control/path chars and caps at 80 chars. |

---

## Cross-References
- Previous: [Chapter 06 — Complete Frontend Internals](docs/engineering-handbook/06-frontend-internals.md)
- Next: [Chapter 08 — Data Flow & Execution Pipelines](docs/engineering-handbook/08-data-flow.md)

---

# Chapter 08 — Data Flow & Execution Pipelines

This chapter traces the exact step-by-step execution paths across frontend and backend for every major workflow in the application.

---

## 1. Pipeline 1: Live Collaborative Edit (Keystroke to Peer Screen)

![Live Collaborative Edit & Yjs Persistence Pipeline](docs/engineering-handbook/diagrams/rendered/06-realtime-collab-pipeline.png)

*Source: [diagrams/mermaid/06-realtime-collab-pipeline.mmd](docs/engineering-handbook/diagrams/mermaid/06-realtime-collab-pipeline.mmd)*

1. **User Action**: Editor types a character in Quill 2.
2. **Quill → Yjs (`frontend/src/lib/yQuill.js:22-25`)**: Quill fires `text-change(delta, old, "user")`. `onQuill` checks `!applying && source !== "silent"` and executes `ydoc.transact(() => ytext.applyDelta(delta.ops), BINDING)`. Also `TextEditor.js:528-531` emits `user-typing`.
3. **Outbox Batching (`frontend/src/lib/collabSession.js:98-128`)**: `ydoc.on("update")` sees `origin !== REMOTE`, triggers `_local(update)`: pushes update to `this.outbox`, calls `_state("dirty")` (which triggers throttled 400 ms `saveDraft` in `TextEditor.js`), and starts a `30 ms` (`BATCH_MS`) timer.
4. **Transmission (`_flushOutbox` → `_send`)**: Merges queued updates via `Y.mergeUpdates(this.outbox)`, increments `this.inflight`, sets `saveState = "saving"`, and emits `socket.timeout(10000).emit("yjs-update", { documentId, epoch, update }, ack)`.
5. **Server Gatekeeping (`backend/src/sockets/collaborationSocket.js:326-354`)**:
   - Checks `documentId === socket.data.documentId`.
   - Consumes from `bucketsFor(socket).update.take()` (200 burst, 60/sec).
   - Queries fresh permissions via `getDocumentAccess(documentId, socket.data.userId)` (re-checked on *every single edit*). Updates `role-changed` or calls `revoke()` if removed; rejects viewers/commenters with `forbidden`.
6. **Locked Persistence (`backend/src/services/collabService.js:235-326`)**:
   - `withLock` acquires local queue → Redis `SET NX PX` lease → `fencing.acquire()` (`$inc collabFence`).
   - `loadRoom()` rebuilds or catches up `room.ydoc` from `CollabUpdate` rows.
   - Verifies `epoch === room.epoch`.
   - Applies client bytes via `Y.applyUpdate(room.ydoc, buf, "remote")`. If unchanged and no pending structs, verifies `assertHolder` and returns `{ ok: true, relay: false, duplicate: true }`.
   - Runs `assertHolder("append-claim")` → `CollabUpdate.create({ documentId, epoch, seq, update })` → `assertHolder("append-commit", w:"majority")`.
   - Increments `room.seq` and `room.rows`, schedules `materialize` (`1000 ms`), and runs `compactLocked` if `room.rows >= 100`.
7. **Ack & Cluster Relay**:
   - Server sends `{ ok: true }` ack to sender (`CollabSession` calls `_maybeIdle()` → `markAcked()` → clears `localStorage` draft!).
   - Server emits `socket.to(documentId).emit("yjs-update", { documentId, epoch, update })` across `@socket.io/redis-adapter` to all peers on all backend instances.
   - Peers' `CollabSession._onRemote` calls `applyRemote(this.ydoc, update)` (`origin = REMOTE`) → `yQuill.onY` applies `quill.updateContents({ ops: event.delta }, "api")` without echoing back.

---

## 2. Pipeline 2: Offline Editing, Reconnect Sync & Draft Recovery

![Offline Editing, Reconnect Sync & Draft Recovery](docs/engineering-handbook/diagrams/rendered/08-offline-sync-and-recovery.png)

*Source: [diagrams/mermaid/08-offline-sync-and-recovery.mmd](docs/engineering-handbook/diagrams/mermaid/08-offline-sync-and-recovery.mmd)*

- **Scenario A (Tab Stays Open Across Disconnect)**:
  1. `socket.on("disconnect")` calls `session.disconnected()` (`synced = false`, increments `generation`, flags `needsPush = true` if `inflight > 0 || outbox.length > 0`).
  2. Quill remains editable (`TextEditor.js:481`). Local edits accumulate in `session.ydoc` and persist every 400 ms to `localStorage` (`ode_draft_v1:<id>`).
  3. On reconnect, `socket.on("connect")` → `session.start()` → `join-document` → `sync()`.
  4. `sync()` exchanges state vectors with `collabService.sync()`: applies server delta to local `ydoc`, then computes `Y.encodeStateAsUpdate(this.ydoc, serverStateVector)` and pushes any offline edits via `_send(missing)`. Once acked, `markAcked()` clears the `localStorage` draft.
- **Scenario B (Tab Closed / Crashed Before Sync)**:
  1. Reopening `/documents/:id` loads `GET /documents/:id` (note: `withDocumentAccess` calls `collab.flush(id)` first so `doc.content` includes all committed `CollabUpdate` rows).
  2. `classifyDraft(found, serverDoc)` compares content, `epoch`, and `baseHash`:
     - `identical`: clears draft silently.
     - `recover`: server hasn't changed; `recoverDraft()` computes `current.diff(draft)` and applies via `q.updateContents(change, "user")`.
     - `stale` (`newer-server`): automatically creates a safety checkpoint (`POST /documents/:id/versions`) of current server content, then computes `rebaseDraft(Delta, baseOps, draftOps, currentOps)` (3-way OT transform) and applies the rebased diff!

---

## 3. Pipeline 3: Authentication, Session Refresh & Logout

![Phase 6 HttpOnly Refresh Rotation & Theft Detection](docs/engineering-handbook/diagrams/rendered/12-session-security-flow.png)

*Source: [diagrams/mermaid/12-session-security-flow.mmd](docs/engineering-handbook/diagrams/mermaid/12-session-security-flow.mmd)*

1. **Sign-In**: `LoginPage` fetches `POST /auth/nonce` → Google GIS returns `credential` → `POST /auth/google` verifies Google signature + `audience` + consumes `AuthNonce` atomically → upserts `User` → `sessions.create()` inserts `Session` with `sha256(secret)` and sets `Set-Cookie: __Secure-ode_rt=<sid>.<secret>; Path=/auth; HttpOnly; SameSite=Lax`, returning a 15-minute access JWT kept solely in JS RAM (`liveToken`).
2. **Proactive & Reactive Refresh**: Every 12 minutes (`AuthContext.js:32-33`) or on any HTTP `401` (`api.js:42`), `AuthContext.refresh()` runs under `navigator.locks("ode-refresh")` sending `POST /auth/refresh` with `credentials: "include"` and `X-ODE-CSRF: "1"`.
3. **Global Logout**: `signOut()` calls `POST /auth/logout` (`keepalive: true`), which clears the cookie, increments `User.tokenVersion`, deletes all `Session` rows for that user, and calls `io.endUserSessions(userId)` across all backend instances to emit `"session-ended"` and disconnect every live WebSocket.

---

## 4. Pipeline 4: Version Checkpoint, Diff Comparison & Epoch-Bumping Restore

![Version Restore & Collaboration Epoch Transition Sequence](docs/engineering-handbook/diagrams/rendered/10-version-restore-epoch-flow.png)

*Source: [diagrams/mermaid/10-version-restore-epoch-flow.mmd](docs/engineering-handbook/diagrams/mermaid/10-version-restore-epoch-flow.mmd)*

1. **Checkpoint (`POST /documents/:id/versions`)**: Under `withLock`, flushes pending collab edits (`flushLocked`), verifies fencing token (`assertHolder(..., { durable: false })`), and calls `createVersion` (`Document.findByIdAndUpdate($inc: { version: 1 })` → `Version.create` with `versionNumber = doc.version - 1`).
2. **Compare (`GET /documents/:id/versions/:n/compare?to=current|m`)**: Flushes live edits via `withDocumentAccess("read")`, loads source/target Deltas, runs `diffDeltas()` (`diffWordsWithSpace`), returns segments + word stats.
3. **Restore (`POST /documents/:id/versions/:n/restore`)**:
   - Acquires `withLock`, flushes pending edits, checks optional `expectedRestoreCount`, asserts fencing holder.
   - Calls `autoSnapshot(..., "pre-restore")` so current work is never lost.
   - Executes atomic `fencing.guardedUpdate` setting `content`, `snippet`, `wordCount`, and `$inc: { restoreCount: 1 }`.
   - Creates a `kind: "restore"` `Version` row and calls `collab.startEpochLocked` (discards server room, deletes `CollabUpdate` rows with `epoch < newEpoch`).
   - Emits `"document-restored"` to the Socket.IO room across all instances.
   - Connected clients call `handleEpochChange(newEpoch)` (`TextEditor.js:249-272`): stash any unsaved edits as a recoverable draft, destroy `yQuill` binding, call `session.reset(newEpoch)` (destroying old `Y.Doc` and creating a fresh one), and re-sync cleanly in the new epoch.

---

## 5. Pipeline 5: Durable Comment Anchors & Real-Time Thread Sync

![Durable Comment Anchor & Epoch Re-Anchoring Lifecycle](docs/engineering-handbook/diagrams/rendered/09-comment-anchor-lifecycle.png)

*Source: [diagrams/mermaid/09-comment-anchor-lifecycle.mmd](docs/engineering-handbook/diagrams/mermaid/09-comment-anchor-lifecycle.mmd)*

- Creating (`POST /comments`), replying (`POST /comments/:id/reply`), resolving (`PATCH /comments/:id/resolve`), and deleting (`DELETE /comments/:id`) all invoke `notifyChanged(req, docId, kind)` which broadcasts `"comments-changed"` to the Socket.IO room (`io.to(docId)`), prompting every open editor tab to reload `GET /comments/:id`.
- On `GET /comments/:documentId`, `collabService.resolveComments()` resolves current-epoch relative positions, upgrades legacy or post-restore comments by matching `c.quote` via `findQuote()`, and persists upgraded anchors silently (`{ timestamps: false }`).

---

## 6. Pipeline 6: Document Export (PDF, DOCX, Markdown)

1. Frontend `exportAs()` (`TextEditor.js:702-714`) flushes local unsaved edits first via `await saveNow()` so the export includes the user's latest keystroke.
2. Backend `exportRoutes.js` runs `[requireAuth, withDocumentAccess("read")]` — which calls `collab.flush(id)` so `req.doc.content` includes all collaborators' committed edits across all instances.
3. **Markdown**: Synchronous `deltaToMarkdown(req.doc.content)`.
4. **DOCX**: Maps `toLines(doc.content)` to `docx` `Paragraph` + `TextRun` (preserving headings 1–6, bullets, ordered numbering, bold/italic/underline/strike, noting images/embeds) and serializes via `Packer.toBuffer(docx)`.
5. **PDF**: `pdfService.buildHtml(req.doc)` converts Delta to escaped HTML, replaces remote `http(s)` image URLs with `[image: URL]` (preventing SSRF), injects strict meta CSP (`default-src 'none'; img-src data:; style-src 'unsafe-inline'`), and sends HTML either to `PDF_RENDERER_URL/render` (isolated `renderer` container) or local `pdfRenderCore.renderHtml()`. Response is validated for HTTP `200`, `application/pdf`, `<= PDF_MAX_BYTES` (50 MB), and `%PDF-` magic bytes before streaming to the browser.

---

## Cross-References
- Previous: [Chapter 07 — Core Algorithms & Implementation](docs/engineering-handbook/07-core-algorithms.md)
- Next: [Chapter 09 — State Management & Internal Data Structures](docs/engineering-handbook/09-state-management.md)


---

## 7. Practical Source-Code Tracing Exercises (Follow Along in the Repo)

Use these six guided walkthroughs to trace live features from UI interaction down to database/Redis operations and back.

### Exercise 1: "User types a character in the editor"
1. **Open first**: `frontend/src/TextEditor.js` (line 311 `new Quill`, line 432 `bindQuill`, line 528 `onText`).
2. **Which function receives the change**: Quill fires `"text-change"` with `source === "user"`. Two handlers run:
   - `TextEditor.js:528` (`onText`) emits `"user-typing"` over Socket.IO.
   - `frontend/src/lib/yQuill.js:22` (`onQuill`) verifies `!applying && source !== "silent"` and calls `ydoc.transact(() => ytext.applyDelta(delta.ops), BINDING)`.
3. **What happens next on the client**:
   - `yjs` fires `ydoc.on("update")` (`frontend/src/lib/collabSession.js:98`), sees `origin !== REMOTE`, and calls `this._local(update)`.
   - `_local` pushes the binary update into `this.outbox`, calls `_state("dirty")` (updating `TextEditor`'s `saveState` to `"dirty"` and scheduling a 400 ms `localStorage` draft via `scheduleDraft`), and starts a 30 ms `batchTimer`.
   - `_flushOutbox()` merges queued updates (`Y.mergeUpdates`) and `_send()` sets `saveState = "saving"`, increments `this.inflight`, and sends `socket.timeout(10000).emit("yjs-update", { documentId, epoch, update }, ack)`.
4. **Server reception & gatekeeping**: Open `backend/src/sockets/collaborationSocket.js:326` (`socket.on("yjs-update")`). It verifies `documentId === socket.data.documentId`, checks `bucketsFor(socket).update.take()`, queries `getDocumentAccess(documentId, socket.data.userId)` against MongoDB, checks `canEdit(role)`, and calls `collab.applyClientUpdate(...)`.
5. **Where it is persisted**: Open `backend/src/services/collabService.js:235` (`applyClientUpdate`).
   - Calls `coordination.withLock(documentId, ...)` (`backend/src/services/coordination.js:110`), which queues locally, acquires Redis `SET ode:lock:<id> NX PX 15000` (if Redis configured), and calls `fencing.acquire(documentId)` (`backend/src/services/fencing.js:36` — `$inc: { collabFence: 1 }` with `w: "majority"`).
   - `loadRoom()` rebuilds/catches up `room.ydoc`; `Y.applyUpdate(room.ydoc, buf, "remote")` applies the bytes.
   - Executes `fencing.assertHolder(..., "append-claim", { durable: false })` → `CollabUpdate.create({ documentId, epoch, seq, update })` (`w: "majority"`) → `fencing.assertHolder(..., "append-commit")` (`w: "majority"`).
   - Calls `scheduleMaterialize(room)` (1000 ms later writes `Document.content` via `fencing.guardedUpdate`) and `compactLocked(room)` if `room.rows >= 100`.
6. **How collaborators receive it**: Back in `collaborationSocket.js:361`, if `res.relay` is true, `socket.to(documentId).emit("yjs-update", ...)` publishes through `@socket.io/redis-adapter` to peer tabs. Peers' `CollabSession._onRemote` (`collabSession.js:53`) calls `applyRemote(this.ydoc, update)` (`REMOTE` origin) → `yQuill.onY` (`yQuill.js:26`) calls `quill.updateContents({ ops: event.delta }, "api")`.
7. **Acknowledgement & saved state**: `collaborationSocket.js:362` invokes `reply(ack, { ok: true })`. Sender's `CollabSession._send` (`line 138`) decrements `inflight`, calls `_maybeIdle()`, sets `saveState = "saved"`, fires `onIdle` → `markAcked()` (`TextEditor.js:224`), which clears `ode_draft_v1:<id>` from `localStorage` and updates `ackedHashRef`/`lastSaved`. `EditorStatus.js` displays `"Saved"`.

### Exercise 2: "Owner downgrades an active Editor to Viewer"
1. **Open first**: `frontend/src/ShareModal.js:53` (`changeRole`). Sends `PATCH /documents/:id/share/:userId` with `{ role: "viewer" }`.
2. **Backend route**: `backend/src/routes/shareRoutes.js:103-137` verifies `requireAuth`, checks `doc.owner.toString() === req.user.userId`, validates `role`, updates `entry.role = "viewer"`, saves `doc`, and awaits `revalidate(req, doc._id)`.
3. **Cluster fan-out**: `collaborationSocket.js:233` (`io.revalidateDocument`) runs `revalidateLocal(id)` on the local instance and `io.serverSideEmitWithAck("ode:revalidate", id)` across Redis to all other instances.
4. **Live enforcement**: `revalidateLocal` (`line 146`) re-reads `getDocumentAccess` from MongoDB, updates `socket.data.role = "viewer"`, and emits `"role-changed"` (`{ documentId, role: "viewer" }`).
5. **Frontend reaction**: `TextEditor.js:495` updates `session.role`, sets `editableRef.current = false`, calls `quill.disable()`, updates `EditorStatus` to `"View only"`, and shows a toast. Even if the client ignored this, the next `yjs-update` on the server would hit `if (!canEdit(role))` (`collaborationSocket.js:346`) and return `{ ok: false, code: "forbidden" }`.

### Exercise 3: "User adds a comment and another user resolves it"
1. **Open first**: `frontend/src/TextEditor.js:799` (`startComment`) & `810` (`submitDraft`).
2. **Anchor capture**: Calls `makeAnchor(collabRef.current.ytext, collabRef.current.epoch, index, length)` (`frontend/src/lib/commentAnchor.js:16`) encoding `Y.RelativePosition` (`assoc=0` start, `assoc=-1` end) plus `quote`.
3. **Persistence & broadcast**: `POST /comments` (`backend/src/routes/commentRoutes.js:56-115`) runs `withDocumentAccess("comment")` (flushing collab state first), validates `collab.validRelative()` & `sent.epoch === currentEpoch`, creates `Comment`, and calls `notifyChanged(req, req.doc._id, "created")` (`io.to(docId).emit("comments-changed")`).
4. **Live position resolution**: Collaborator tabs receive `"comments-changed"` (`TextEditor.js:507`), call `loadComments()` → `GET /comments/:documentId` (`commentRoutes.js:117-153`) → `collab.resolveComments()` (`collabService.js:492`), returning live `{ position, orphaned }`. Locally, `TextEditor.js:619` re-resolves via `withLivePositions` within 250 ms of any Yjs edit.
5. **Resolve**: Peer clicks Resolve in `frontend/src/components/SidePanel.js:144` → `PATCH /comments/:id/resolve` (`commentRoutes.js:171`) → `forComment("comment")` → updates `resolved: true, resolvedBy, resolvedAt` → emits `"comments-changed"`.

### Exercise 4: "Editor restores version 2 while collaborators are connected"
1. **Open first**: `frontend/src/components/VersionViewer.js:107` (`doRestore`) → `TextEditor.js:784` (`restoreVersion`), which awaits `saveNow()` first and posts `POST /documents/:id/versions/:n/restore`.
2. **Backend atomic epoch transition**: `backend/src/routes/versionRoutes.js:154-221` acquires `withLock`, calls `collab.flushLocked`, verifies `fencing.assertHolder`, calls `autoSnapshot("pre-restore")`, runs `fencing.guardedUpdate` setting `content` and `$inc: { restoreCount: 1 }`, inserts a `kind: "restore"` `Version`, and calls `collab.startEpochLocked(docId, updated.restoreCount)` (`collabService.js:373`, deleting `< newEpoch` `CollabUpdate` rows).
3. **Broadcast & client reset**: Emits `"document-restored"` to `io.to(docId)` (`versionRoutes.js:202`). Connected clients run `handleEpochChange(newEpoch)` (`TextEditor.js:249`), stashing unsaved local text as a draft, destroying `yQuill`, and calling `session.reset(newEpoch)` (`collabSession.js:256`) to wipe the old `Y.Doc` and sync cleanly on the new epoch.

### Exercise 5: "User edits offline, closes tab, and recovers after others edited"
1. **Offline persistence**: While offline, `TextEditor.js:414-417,212-217` throttles `saveDraft(id, ...)` (`frontend/src/lib/drafts.js:16`) storing `content`, `baseHash` (`hashContent`), `baseContent`, and `epoch` into `localStorage` (`ode_draft_v1:<id>`).
2. **Reopen classification**: On next visit, `TextEditor.js:347-369` loads `GET /documents/:id` and runs `classifyDraft(found, serverDoc)` (`drafts.js:106`). Because `hashContent(server.content) !== draft.baseHash`, it returns `{ kind: "stale", reason: "newer-server" }` and opens `RecoveryDialog.js`.
3. **3-way OT merge**: Clicking **"Merge my changes"** invokes `recoverDraft()` (`TextEditor.js:721`), creates a `"Before recovering local draft"` checkpoint (`POST /versions`), computes `rebaseDraft(Delta, base.ops, draft.ops, current.ops)` (`drafts.js:128`), and applies `q.updateContents(change, "user")`, which syncs through Yjs to everyone.

### Exercise 6: "User exports a document as PDF"
1. **Open first**: `frontend/src/TextEditor.js:702` (`exportAs("pdf", "PDF")`) awaits `saveNow()` then calls `downloadFile(..., "/export/:id/pdf", ...)` (`frontend/src/lib/api.js:60`).
2. **Backend flush & HTML build**: `backend/src/routes/exportRoutes.js:36` runs `[requireAuth, withDocumentAccess("read")]` (calling `collab.flush(id)` first!) then `pdfService.renderDocument(req.doc)` (`backend/src/services/pdfService.js:65`). `buildHtml()` converts Deltas via `deltaConverters.deltaToHtml()`, neutralizes `http(s)` `<img>` tags to prevent SSRF, and wraps in a strict CSP HTML string.
3. **Isolated rendering**: If `PDF_RENDERER_URL` is set, `renderRemote()` POSTs HTML with `Authorization: Bearer ${PDF_RENDERER_TOKEN}` through `render-proxy` (`deploy/nginx-render-proxy.conf`) to `renderer/server.js:19`, which runs `pdfRenderCore.renderHtml()` (`backend/src/services/pdfRenderCore.js:46`) with JS disabled, `data:`-only request interception, DNS/proxy blackhole flags, and optional `unshare -n` netns.
4. **Validation & download**: `renderRemote` verifies `200`, `application/pdf`, size `<= 50 MB`, and `%PDF-` magic bytes; `downloadFile` reads the Blob into a temporary `ObjectURL` and triggers browser download.

---

# Chapter 09 — State Management & Internal Data Structures

## 1. CollabSession Client State Machine

![CollabSession Client State Machine](docs/engineering-handbook/diagrams/rendered/11-state-machine.png)

*Source: [diagrams/mermaid/11-state-machine.mmd](docs/engineering-handbook/diagrams/mermaid/11-state-machine.mmd)*

---

## 2. State Ownership Matrix

### 2.1 Frontend State Ownership

| State / Ref | Owner | Values / Type | Who Reads It | Who Updates It | Persistence |
|---|---|---|---|---|---|
| `liveToken` | `lib/api.js` | JWT string \| `null` | `apiOnce`, `downloadFile`, `TextEditor` Socket `auth` | `AuthContext.apply()`, `logout()` | **RAM only** (cleared on tab close) |
| `user`, `token`, `loading` | `AuthContext.js` | User object, JWT gate, boolean | `PrivateRoute`, `AppSidebar`, `LoginPage`, `TextEditor`, `useDocuments` | `apply()`, `logout()`, `refresh()` | React state |
| `documents` | `hooks/useDocuments.js` | Array of document summaries (no `content`) | `DocumentsDashboard`, `AppSidebar` | `load()`, `remove()`, `rename()`, `setStar()`, `duplicate()` | React state |
| `phase`, `role`, `title` | `TextEditor.js` | `"loading"\|"ready"\|"error"`, role enum, string | `TextEditor` UI, `EditorStatus`, `ShareModal` | Document fetch `useEffect`, `onRole`, `role-changed`, `onChange` | React state (`title` synced to DB) |
| `conn`, `saveState`, `saveError` | `TextEditor.js` | `"connecting"\|"online"\|"offline"`, `"saved"\|"dirty"\|"saving"\|"error"` | `EditorStatus`, offline banner | Socket events + `CollabSession` `onState` | React state |
| `ydoc`, `epoch`, `synced`, `inflight`, `outbox`, `needsPush`, `generation` | `CollabSession` (`lib/collabSession.js`) | `Y.Doc`, integer, booleans, `Uint8Array[]` | `TextEditor`, `yQuill`, `commentAnchor` | `start()`, `sync()`, `_local()`, `_send()`, `disconnected()`, `reset()` | JS heap (`ydoc` rebuilt on `reset`/`destroy`) |
| `ode_draft_v1:<id>` | `lib/drafts.js` | `{ content, baseUpdatedAt, baseHash, baseContent, epoch, savedAt }` | `TextEditor` on open (`classifyDraft`) | `writeDraftNow()`, `finalFlushRef`, `handleEpochChange` | `window.localStorage` (max 20, 30 days) |
| `ode_view`, `ode_sort`, `ode_layout`, `ode_page`, `ode_sidebar` | `DocumentsDashboard.js`, `TextEditor.js` | UI preferences | Dashboard / Editor chrome | User toggle effects | `window.localStorage` |

### 2.2 Backend State Ownership

| State | Owner | Scope | Lifetime | Authority / Durability |
|---|---|---|---|---|
| `rooms` Map (`documentId -> room`) | `collabService.js` | Per-backend process | While active editors exist or until `discardRoom`/`release` | **Ephemeral cache** of MongoDB `CollabUpdate` log |
| `local` Promise Map & `held` Lease Map | `coordination.js` | Per-backend process | Duration of `withLock` call | Ephemeral queue + active lease tracking for shutdown cleanup |
| `als` (`AsyncLocalStorage`) | `lockContext.js` | Per-async call chain | Duration of `withLock` callback | Carries `{ fence, lost, enforced }` implicitly to `fencing.js` |
| `ode:lock:<docId>` | Redis (`coordination.js`) | Cluster-wide | `LOCK_TTL_MS` (15 s, renewed every 5 s) | Advisory mutual exclusion (ephemeral; rebuilt safely after failover) |
| `buckets` / `connectBuckets` | `collaborationSocket.js` | Per-backend process | Socket lifetime / LRU 5000 | Per-socket & per-IP rate limiting |
| `counters`, `gauges`, `hist` | `utils/metrics.js` | Per-backend process | Process uptime | In-memory operational telemetry |
| `User`, `Session`, `AuthNonce`, `Document`, `CollabUpdate`, `Version`, `Comment` | MongoDB (`models/*.js`) | Cluster-wide | Durable (`Session`: 7d/30d TTL; `AuthNonce`: 600s TTL) | **Sole durable source of truth** (`w:"majority"`, `journal:true`) |

---

## 3. MongoDB Data Schemas & Key Data Structures

### 3.1 `Document` (`backend/src/models/Document.js`)
```js
{
  _id: ObjectId,
  title: String,                 // default "Untitled Document"
  content: { ops: Array },       // Materialised view of Y.Text (Quill Delta)
  owner: ObjectId,               // ref: "User"
  collaborators: [{ userId: ObjectId /* ref: "User" */, role: "viewer"|"editor"|"commenter" }],
  version: Number,               // Atomic counter; next versionNumber = version - 1
  restoreCount: Number,          // Collaboration epoch (0, 1, 2, ...)
  collabMaterializedSeq: Number, // Highest CollabUpdate.seq already reflected in content
  collabFence: Number,           // Monotonic durable fencing token incremented on lock acquire
  collabHeadSeq: Number,         // Advisory highest claimed seq under current fence
  starredBy: [ObjectId],         // Filtered per-user in documentRoutes.clientView()
  snippet: String,               // 160-char plain-text preview for dashboard
  wordCount: Number,             // Denormalized word count
  createdAt: Date, updatedAt: Date
}
```

### 3.2 `CollabUpdate` (`backend/src/models/CollabUpdate.js`)
- Fields: `{ documentId, epoch, update: Buffer, seq: Number, createdAt }`.
- Schema write concern: `{ w: "majority" }`.
- Indexes:
  1. `{ documentId: 1, epoch: 1, _id: 1 }`
  2. `{ documentId: 1, epoch: 1, seq: 1 }` (`unique: true`, `partialFilterExpression: { seq: { $type: "number" } }`).

### 3.3 `Version` (`backend/src/models/Version.js`)
- All fields marked `immutable: true` (except `originalVersionNumber` set only by `migrate-version-index.js` when renumbering legacy duplicates).
- Fields: `{ documentId, content, editedBy, versionNumber, kind: "auto"|"checkpoint"|"restore", name, restoredFrom, originalVersionNumber, wordCount, charCount, createdAt }`.
- Unique index: `{ documentId: 1, versionNumber: 1 }`.

### 3.4 `Comment` (`backend/src/models/Comment.js`)
- Fields: `{ documentId, userId, text, position: { index, length }, anchor: { start, end, epoch }, quote, resolved, resolvedBy, resolvedAt, replies: [{ userId /* ref:"User" */, text, createdAt }], createdAt, updatedAt }`.

### 3.5 `Session` (`backend/src/models/Session.js`) & `AuthNonce` (`AuthNonce.js`)
- `Session`: `{ _id: sid, userId, refreshHash, prevHash, createdAt, rotatedAt, expiresAt (TTL 0), absoluteExpiresAt, ua }`.
- `AuthNonce`: `{ _id: sha256(nonce), createdAt (TTL 600s) }`.

---

## 4. State Consistency Invariants

1. **Epoch Invariant**: Every `CollabUpdate` row, `CollabSession` instance, and `Comment.anchor` carries `epoch` (`Document.restoreCount`). Updates or anchors from an older epoch are never merged into a newer epoch.
2. **Materialization Invariant**: `Document.collabMaterializedSeq <= max(CollabUpdate.seq)`. Whenever any REST endpoint reads document content (`GET /documents/:id`, `duplicate`, `versions`, `export`), `withDocumentAccess` or `flushFor` runs `collab.flush()` first so `Document.content` is never stale relative to acknowledged socket edits.
3. **Room-vs-DB Invariant**: On any failure while writing to `CollabUpdate` or verifying `assertHolder`, `discardRoom(documentId)` immediately deletes the in-memory room so memory never diverges ahead of MongoDB.

---

## Cross-References
- Previous: [Chapter 08 — Data Flow & Execution Pipelines](docs/engineering-handbook/08-data-flow.md)
- Next: [Chapter 10 — Performance & Optimization](docs/engineering-handbook/10-performance.md)

---

# Chapter 10 — Performance & Optimization

This chapter documents the **implemented** performance optimizations found in the repository, their trade-offs, verification harnesses (`backend/load/`), and recommended future optimizations.

---

## 1. Implemented Optimizations Breakdown

| Optimization | Problem Solved | Implemented Solution & File | Trade-Off |
|---|---|---|---|
| **30 ms Client Outbox Batching** | Fast typing generates one Yjs update per keystroke, flooding WebSocket frames and Redis/Mongo locks. | `CollabSession._local()` pushes updates into `this.outbox` and coalesces them via `Y.mergeUpdates(this.outbox)` every `BATCH_MS = 30` ms (`collabSession.js:5,116-128`). | Adds up to 30 ms local buffering latency before transmission. |
| **1000 ms Lazy Server Materialization** | Converting `Y.Text.toDelta()`, computing stats/snippets, and updating `Document.content` on every keystroke batch saturates MongoDB. | `collabService.scheduleMaterialize()` debounces materialization to `COLLAB_MATERIALIZE_MS` (default `1000 ms`), while `flush()`/`flushFor()` materialize synchronously on reads (`collabService.js:32,149-158,332-365`). | `Document.content` lags up to 1 s behind `CollabUpdate` while editing; resolved transparently on REST reads. |
| **Scoped Dashboard Flush (`flushFor`)** | Flushing *all* active rooms on `GET /documents` cost $O(\text{all active rooms})$ locked writes (identified as B3 defect in `documentRoutes.js:40`). | `GET /documents` queries visible IDs first and calls `collab.flushFor(ids)` + `.select("-content")` (`documentRoutes.js:41-46`, `collabService.js:357-360`). | Dashboard queries still pay one lightweight ID query before flushing only the caller's locally active rooms. |
| **Log Compaction (`compactLocked`)** | Unbounded `CollabUpdate` rows slow `loadRoom()` and inflate MongoDB storage. | Every `COLLAB_COMPACT_EVERY` (`100`) updates or on `release(..., { clusterEmpty: true })`, `Y.mergeUpdates()` collapses rows into 1 (`collabService.js:161-184`). | Periodic compaction spike (1 `Y.mergeUpdates` + `deleteMany`) once per 100 updates. |
| **Light Auth Projection** | Unauthorized callers hitting `withDocumentAccess` could trigger `collab.flush` or load large `Document.content` payloads. | `documentAccess.js:16-18` queries `"owner collaborators"` first, only calling `collab.flush(id)` and loading full content if the caller has a role. | Authorized readers incur 2 small DB reads instead of 1 when a room needs flushing. |
| **In-Process Lock Queue (`local` Map)** | Multiple coroutines on the same backend instance polling Redis for the same `docId` waste Redis RTTs. | `coordination.js:110-122` serializes local callers in `local` Promise Map before contending on Redis `SET NX PX`. | None; strictly reduces Redis contention. |
| **Memoized Static Toolbar (`EditorToolbar`)** | React re-renders (selection/word-count/presence updates) would thrash Quill's complex DOM pickers. | `export default memo(EditorToolbar)` (`EditorToolbar.js:57`) with stable props (`toolbarRef`, `className`). | Toolbar markup cannot depend on dynamic React state. |
| **Throttled UI Computations** | Recomputing word counts, document outline, comment anchors, and localStorage drafts on every keystroke freezes typing on long docs. | Throttled/debounced timers in `TextEditor.js` & `SidePanel.js`: Draft save `400 ms`, Anchor resolution `250 ms`, Outline `250 ms`, Word count `200 ms`, Title save `600 ms`, Find/Replace `150 ms`. | Minor UI indicator lag (150–600 ms) during continuous typing. |
| **Size Guards on Hashing & Diffing** | Hashing or diffing multi-megabyte documents blocks the JS thread. | `TextEditor.js:59-60` skips content hashing above `500,000` chars (`MAX_HASH_LENGTH`) and baseContent cloning above `200,000` chars; `diffService.js:4-5` caps diffs at `2,000,000` chars and `4000 ms`. | Very large documents omit 3-way draft base merge and return `413` on diff. |
| **CSS Custom Highlight API** | Highlighting search matches or comment flashes by inserting/removing Quill `<span class="ql-highlight">` attributes pollutes Yjs history and triggers DOM layout thrashing. | `rangeHighlight.js:44-53` uses `CSS.highlights.set(...)` (`::highlight`) which paints zero-mutation ranges directly in the browser compositor. | Gracefully degrades (no highlight, selection fallback) on browsers without `CSS.highlights`. |
| **Bounded PDF Export Queue** | Launching unlimited headless Chromium processes crashes the host with OOM. | `pdfRenderCore.js:29-44` bounds concurrent Chrome launches via `PDF_CONCURRENCY` (`2`), `PDF_QUEUE` (`6`), and `PDF_TIMEOUT_MS` (`30000 ms`), returning `code: "BUSY"` (`503` + `Retry-After: 5`). | Concurrent bursts beyond 8 queued exports receive `503` retryable errors. |
| **Nginx Static Caching & Keepalive** | Repeated static asset downloads and TCP handshakes slow page loads and backend proxying. | `frontend/nginx.conf` caches `/static/` for `1y` (`immutable`) while keeping `/index.html` `no-cache`; `nginx-lb.conf` maintains `keepalive 32` to backends. | Requires cache-busting filenames (handled by CRA Webpack hashes). |

---

## 2. Load Testing & Performance Verification Infrastructure (`backend/load/`)

**Verified Implementation Fact**: The `backend/load/` directory contains a full multi-process benchmark harness (`lib.js` boots 3 backends + 3 Redis/Sentinels + 3-member Mongo replica set with rate limits raised and records `config.limitsRaised`):
- `loadtest.js`: Measures socket edit ack latency (`p50`, `p95`, `p99`, `max`), cross-backend sync delay, REST latency, CPU%, RSS MB, FDs, Redis memory/clients, MongoDB connections, and **load-generator event-loop lag** (`genLagMs`) so test-runner saturation cannot masquerade as server latency.
- `eld-hook.js`: Measures event-loop delay (`monitorEventLoopDelay` / histogram) inside backend processes.
- `progressive.sh` & `summarize.js`: Runs progressive concurrency steps.
- `soak.js` & `soaksummary.js`: Long-running soak testing for memory/FD leak detection.
- `sessionOverhead.js` & `resyncOverhead.js`: Quantifies Phase 6 session verification and post-failover resync costs.

---

## 3. Recommended Future Optimizations (Not Yet Implemented)

1. **External Object Storage for Images**: Move pasted images (`TextEditor.js:289-309`) from 2.5 MB inline base64 Data URIs inside `CollabUpdate` / `Document.content` to signed object-storage URLs (S3/GCS) to shrink Yjs room RAM, MongoDB BSON size, and WebSocket payloads.
2. **Code Splitting (`React.lazy`)**: Lazy-load `TextEditor` (which bundles `quill`, `quill-cursors`, and `yjs`) separately from `DocumentsDashboard` and `LoginPage` so initial login/dashboard bundle size drops significantly.
3. **Web Worker Offloading**: Move FNV-1a content hashing (`drafts.js`) or large Delta diffing off the main thread if document sizes grow past 500k characters.
4. **Centralized Metrics Aggregation**: Export `/metrics` Prometheus scrapes into Prometheus/Grafana rather than querying individual backend instances.

---

## Cross-References
- Previous: [Chapter 09 — State Management & Internal Data Structures](docs/engineering-handbook/09-state-management.md)
- Next: [Chapter 11 — Testing & Quality Engineering](docs/engineering-handbook/11-testing-and-quality.md)

---

# Chapter 11 — Testing & Quality Engineering

## 1. Testing Pyramid Diagram

![Testing & Quality Engineering Pyramid](docs/engineering-handbook/diagrams/rendered/13-testing-pyramid.png)

*Source: [diagrams/mermaid/13-testing-pyramid.mmd](docs/engineering-handbook/diagrams/mermaid/13-testing-pyramid.mmd)*

---

## 2. Complete Test Suite Inventory

### 2.1 Frontend Unit & Component Tests (`frontend/src/__tests__/`)
Runner: Jest via `react-scripts test --watchAll=false` (with `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, and `setupTests.js` polyfilling `globalThis.crypto` for `yjs`/`lib0`).
1. `auth.test.js` (72 lines): Tests cookie refresh on load (`credentials: "include"`, `X-ODE-CSRF`), legacy `ode_auth` migration & removal, `401` no-retry-storm, `409` race retry, `signOut` `/auth/logout` call, and `api()` transparent refresh-on-401.
2. `collab.test.js` (527 lines): Uses `FakeQuill` + `quill-delta` + mocked socket to test `bindQuill` round-trips, trailing `\n` preservation, `CollabSession` 30 ms batching, disconnect/reconnect state-vector sync, stale epoch blocking, forbidden handling, and `rebaseDraft` 3-way OT merges.
3. `anchor.test.js` (70 lines): Tests `makeAnchor`, `resolveAnchor`, edge insertions staying outside, interior insertions growing the anchor, partial/full deletion (`orphaned`), concurrent replica convergence, and `withLivePositions`.
4. `drafts.test.js` (64 lines): Tests `saveDraft`/`loadDraft`/`clearDraft`, corrupt JSON cleanup, `QuotaExceededError` safety, `pruneDrafts` (30-day & 20-cap), and `classifyDraft` verdicts.
5. `commentThreads.test.js` (74 lines): Tests `SidePanel` open/resolved filtering, badge counting open threads only, resolve/re-open handlers, two-step delete confirmation, and author/owner-only delete visibility.
6. `share.test.js` (81 lines): Tests `ShareModal` role selectors, optimistic `PATCH` + rollback on `403`, ownership transfer confirmation dialog, and inviting with `commenter` role.
7. `ui.test.js` (53 lines): Tests `Dialog`/`ConfirmDialog` ARIA modal + Escape handling, `Menu` keyboard/open/close, and `initialsOf`/`findMatches`/`countWords`/`timeAgo`.

### 2.2 Backend Unit / In-Process Tests (`backend/test/*.test.js`)
Runner: `node --test "test/*.test.js"`. Uses `test/helpers/fakeModels.js` (in-memory Mongoose stand-ins) paired with **real Express, real HTTP servers, real Socket.IO, and real Yjs** (`test/helpers/harness.js` `YClient`).
- `converters.test.js`: Pure function tests for `deltaToHtml`, `javascript:` link blocking, `deltaToMarkdown`, `safeFilename`, malformed inputs.
- `api.test.js`: CRUD, role permissions, stranger `404` stealth, XSS escaping in exports.
- `collab.test.js` (via `scenarios/collabScenarios.js`): Multi-client Yjs convergence, offline edits, reconnects, backend restarts.
- `roles.test.js`: Owner-only role changes, live socket `role-changed` downgrade/upgrade, collaborator removal (`access-revoked`), ownership transfer.
- `versions.test.js`: Checkpoint creation, pagination, diff comparison, restore epoch transition (`document-restored`), snapshot interval policies.
- `anchors.test.js`: `Y.RelativePosition` survival across concurrent edits, partial/full deletion orphaning, restore quote re-anchoring.
- `commentsWorkflow.test.js`: Comment create/reply/resolve/re-open/delete permissions, `comments-changed` socket events, malformed IDs returning `404`.
- `dashboard.test.js`: Listing without `content`, per-user `starred`, `duplicate`.
- `security.test.js`: Helmet headers, conditional HSTS (`TLS_TERMINATED=1`), CORS allowlist, separate `/auth/refresh` vs `/auth` rate limiters, 413/400 JSON error formatting, `logger.js` secret scrubbing.
- `observability.test.js`: `/health`, `/ready`, `/metrics` JSON & Prometheus format, `METRICS_TOKEN`.
- `pdfExport.test.js` & `rendererService.test.js`: `buildHtml` SSRF neutralization, remote renderer status/type/magic-byte validation, `renderer/server.js` auth & size limits.
- `hardening5d.test.js`: Production config checks (`production.js`), OAuth nonce replay, `TRUST_PROXY` IP extraction.

### 2.3 Real-Database & Cluster Integration Suites (`backend/test/integration/*.test.js`)
Runner: `npm run test:integration` (requires `MONGOD_BIN` or `MONGO_TEST_URI`, plus `redis-server` on `PATH` / `REDIS_BIN`; CI fails if any test is skipped!).
18 suites covering real MongoDB (`mongo.test.js`, `versionIndex.test.js`, `commentAnchors.test.js`, `commentThreads.test.js`, `ownershipTransfer.test.js`, `listFlush.test.js`, `googleAuth.test.js`, `sessions.test.js`), real Redis & Sentinels (`coordination.test.js`, `cluster.test.js`, `fencing.test.js`, `relayRecovery.test.js`, `observability.test.js`, `sentinelClientSupervisor.test.js`, `sentinelFailover.test.js`, `sentinelPremise.test.js`), replica-set failover (`replset.test.js`), and backup/restore (`disasterRecovery.test.js`).

### 2.4 End-to-End Browser & HA Scripts (`qa/`)
- Single-process smoke: `backend/test/e2e-server.js` + `qa/browser-smoke.js` + `qa/browser-smoke-phase2.js` (uses Playwright + `ode_auth` legacy-token init script + `:3002` fault control port `/block`, `/unblock`, `/restart`).
- Cluster browser smokes: `qa/browser-smoke-cluster.js`, `qa/browser-comments.js`.
- Stack & HA verification: `qa/process-stack.js`, `qa/stack-smoke.js`, `qa/browser-deploy.js`, `qa/ha-failover.js`, `qa/ha-resilience.js`, `qa/ha-partition.js`, `qa/tls-verify.js`, `qa/google-real-verify.js`.

---

## 3. Continuous Integration (`.github/workflows/ci.yml`)

CI executes 4 jobs on `ubuntu-22.04` with Node 22:
1. **`backend`**: Installs `poppler-utils`, runs `npm test` with `PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome`, **fails if any test skipped**, runs `npm audit --omit=dev --audit-level=critical`.
2. **`integration`**: Installs `redis-server` + MongoDB `7.0.14`, runs `npm run test:integration`, **fails if any test skipped**.
3. **`frontend`**: Runs `CI=true npx react-scripts test --watchAll=false` and `CI=true npm run build` (ESLint warnings fail the build).
4. **`images`**: Builds `docker compose -f docker-compose.yml -f deploy/docker-compose.smoke.yml` and runs `qa/stack-smoke.js`, verifying `backend1` stops cleanly with exit code `0` and releases all `ode:lock:*` keys in Redis.

---

## 4. Honest Test Execution Report (Current Environment)

- **Executed in This Session (Sandboxed macOS)**:
  - `node --test backend/test/converters.test.js` → **5/5 passed** (`deltaToHtml`, XSS `javascript:` blocking, `deltaToMarkdown`, `safeFilename`, malformed inputs).
  - Full `npm test --prefix backend` and headless Chrome / socket-listening tests failed inside the restricted sandbox due to macOS sandbox port-binding and Keychain (`SecItemCopyMatching failed -50`) restrictions — **not** claimed as passing from this run.
- **Historical Results Recorded in `FINAL_PRODUCT_AUDIT.md`** (archived from prior full-access run):
  - Backend unit: 124 pass, 0 fail, 0 skipped.
  - Frontend unit: 61 pass, 0 fail (7 suites); production build compiled.
  - Real `mongod` + `redis-server` integration (18 files): all passed.
  - Playwright smokes: `browser-smoke-cluster` 31/31, `browser-comments` 25/25, `browser-smoke` 32/32, `browser-smoke-phase2` 51/51.
  - Unverified externally: Real Google OAuth consent flow, shipped Docker images on Docker Hub, `iptables` partitions, TLS, Trivy.

---

## Cross-References
- Previous: [Chapter 10 — Performance & Optimization](docs/engineering-handbook/10-performance.md)
- Next: [Chapter 12 — Complete Engineering Interview Preparation](docs/engineering-handbook/12-interview-preparation.md)

---

# Chapter 12 — Complete Engineering Interview Preparation

This volume contains 30-second, 2-minute, and 5-minute project pitches followed by **160 implementation-grounded technical interview questions** across 20 categories (**A–T**). Every answer cites actual files, functions, and behaviors from this repository; hypothetical scaling questions are explicitly labeled.

---

## Elevator Pitches (Ready to Deliver)

### 30-Second Pitch
"I built **Docs**, a real-time collaborative rich-text document editor engineered for high availability and durability. The frontend uses **React 18, Quill 2, and Yjs CRDT** over WebSockets; the backend runs stateless **Express 5 and Socket.IO** replicas behind Nginx, coordinated by **Redis** pub/sub and leases, with **MongoDB** acting as the durable source of truth via monotonic fencing tokens (`collabFence`) and majority write concerns. It supports offline draft recovery with 3-way OT rebasing, CRDT-anchored threaded comments, immutable version history with epoch-isolated restores, and isolated Chromium PDF export."

### 2-Minute Pitch
"Docs solves the hard consistency and availability problems of collaborative editing without losing acknowledged keystrokes. On the client, Quill 2 is bridged to a `Y.Doc` (`yQuill.js`), batching local binary updates every 30 ms (`CollabSession`) and backing up unsaved edits to `localStorage` every 400 ms (`drafts.js`). On the backend, every incoming `yjs-update` re-checks document permissions against MongoDB, acquires an in-process queue plus a Redis `SET NX PX` lease (`coordination.js`), and obtains a durable MongoDB fencing token (`collabFence` in `fencing.js`). Each update is appended to a `CollabUpdate` log with `w:"majority"` and a partial unique `{documentId, epoch, seq}` index *before* it is acknowledged or relayed across the Redis adapter. `Document.content` is lazily materialized every 1 second and flushed synchronously on REST reads or exports. Restores increment `restoreCount` (creating a new collaboration epoch) so stale clients cannot merge old edits back in, while comments use `Y.RelativePosition` anchors to follow text across concurrent edits and quote-matching to survive restores. Authentication keeps 15-minute access JWTs strictly in JavaScript memory, rotating `HttpOnly` refresh cookies with theft detection, and PDF export delegates HTML rendering to a network-isolated Chromium container (`ode-renderer`)."

### 5-Minute Architecture Deep Dive
Walk through the 2-minute summary, then trace:
1. **Why Redis locks alone are unsafe** (`coordination.js` + `fencing.js` claim-insert-commit pattern + `E11000` unique seq index).
2. **Offline & crash safety** (`CollabSession.sync()` state-vector exchange vs. `classifyDraft()` + `rebaseDraft()` 3-way `Delta.diff`/`transform`).
3. **Comment anchors across edits & restores** (`Y.createRelativePositionFromTypeIndex` with `assoc` `0`/`-1`, `U+FFFC` embed alignment, and `findQuote` migration).
4. **Security & operational hardening** (`sessions.js` `prevHash` + 10s `REFRESH_GRACE_MS`, `production.js` fail-closed checks, `pdfRenderCore.js` SSRF/netns isolation, and `server.js` graceful `SIGTERM` draining).

---

## Category A — Project Overview (Q1–Q8)

### Q1. What problem does this project solve that simple REST auto-saves cannot?
- **Testing**: Systems awareness of concurrency vs. last-write-wins.
- **Short Answer**: REST auto-saves overwrite concurrent edits and lose offline changes; ODE uses Yjs CRDT + an append-only log so concurrent and offline edits merge deterministically.
- **Detailed Explanation**: Replacing `Document.content` via `PUT` causes User B's save to silently clobber User A's edits. Using `Y.Text` (`collabService.js`), every keystroke produces a commutative binary CRDT delta persisted to `CollabUpdate` and merged identically across all replicas.
- **Project Ref**: `backend/src/services/collabService.js`, `frontend/src/lib/collabSession.js`.
- **Follow-up**: *Why keep `Document.content` at all if `CollabUpdate` holds the truth?* **Answer**: `Document.content` serves as a materialized view for fast dashboard snippets (`wordCount`, `snippet`), DOCX/Markdown/PDF exports, and version snapshots (`materialize`, line 119).
- **Misconception**: Thinking Socket.IO alone prevents edit conflicts—WebSockets only transport bytes; Yjs provides conflict resolution.

### Q2. Why is there an explicit "No AI features" rule, and how is it enforced in QA?
- **Testing**: Scope discipline and automated regression checks.
- **Short Answer**: The product intentionally focuses on collaborative durability, HA, and security without AI dependencies; `qa/browser-smoke.js:35` explicitly asserts the rendered dashboard DOM contains no `✨|Rewrite|Summarize` UI.
- **Project Ref**: `README.md:5`, `qa/browser-smoke.js:35`, `backend/package.json`.
- **Follow-up**: *Why might `backend/.env` contain OpenAI/Gemini keys locally?* **Answer**: Local developer `.env` files may hold leftover environment keys, but zero `require()` or `import` statements in `backend/src/`, `frontend/src/`, or `renderer/` reference any AI SDK (`backend/package.json` and `frontend/package.json` list none).
- **Misconception**: Assuming `.env` keys mean an AI service is wired into the application.

### Q3. How does ODE handle document privacy when a non-member requests a document ID?
- **Testing**: Security best practices (IDOR & resource enumeration prevention).
- **Short Answer**: Unauthorized callers always receive HTTP `404 Document not found`, never `403`, so document existence is never leaked.
- **Detailed Explanation**: `withDocumentAccess` (`documentAccess.js:20-22`) returns `404` whenever `!doc || !role`. Similarly, `forComment` (`commentRoutes.js:39-51`) resolves the parent document and delegates to `withDocumentAccess`.
- **Project Ref**: `backend/src/middleware/documentAccess.js`, `backend/src/routes/commentRoutes.js`.
- **Follow-up**: *What if an existing collaborator tries an owner-only action like transfer ownership?* **Answer**: They already know the doc exists, so `shareRoutes.js:154` returns `403`, while strangers still get `404`.
- **Misconception**: Returning `403 Forbidden` to strangers (leaks valid ObjectIds).

### Q4. What roles exist and what can each role do?
- **Testing**: Authorization model understanding.
- **Short Answer**: Four roles: `owner` (full control + rename + delete + share/transfer), `editor` (edit + checkpoint + restore + comment), `commenter` (read + comment/reply/resolve), and `viewer` (read + export + inspect/compare history).
- **Project Ref**: `backend/src/services/access.js`, `backend/src/routes/documentRoutes.js`, `backend/src/routes/versionRoutes.js`.
- **Follow-up**: *Can an editor delete someone else's comment?* **Answer**: No; `commentRoutes.js:189-194` allows deletion only by the comment's author or the document `owner`.
- **Misconception**: Thinking editors can rename or delete the document—both check `owner: req.user.userId` (`documentRoutes.js:124,157`).

### Q5. What happens to a user's workspace if a collaborator is removed or downgraded while editing?
- **Testing**: Real-time authorization enforcement.
- **Short Answer**: `shareRoutes.js` calls `io.revalidateDocument(docId)` across all backend instances, immediately emitting `role-changed` or `access-revoked` and ejecting the socket.
- **Project Ref**: `backend/src/routes/shareRoutes.js:12-15`, `backend/src/sockets/collaborationSocket.js:146-164,233-237`.
- **Follow-up**: *What if the cluster pub/sub message is delayed?* **Answer**: Every `yjs-update` re-queries `getDocumentAccess` from MongoDB (`collaborationSocket.js:337`), plus a 30 s periodic sweep (`SOCKET_REVALIDATE_MS`) re-checks all joined sockets.
- **Misconception**: Checking permissions only at WebSocket handshake/join time.

### Q6. Does the application support Teams, Folders, or Organizations?
- **Testing**: Honest codebase knowledge (not inventing features).
- **Short Answer**: No; sharing is strictly per-document by invited email (`FINAL_PRODUCT_AUDIT.md` §1 Area 8).
- **Project Ref**: `backend/src/models/Document.js`, `frontend/src/ShareModal.js`.
- **Follow-up**: *How would you add workspaces?* **Answer**: Introduce a `Workspace` model with `members: [{ userId, role }]`, reference `workspaceId` on `Document`, and extend `access.js` to resolve inherited workspace roles.
- **Misconception**: Inventing a Workspace/Team model from Google Docs assumptions.

### Q7. How can a developer run and test the full UI locally without Google OAuth or MongoDB?
- **Testing**: Developer workflow familiarity.
- **Short Answer**: Build the frontend (`npm run build`) and run `node backend/test/e2e-server.js`, which serves the SPA on `:3001`, API on `:3000`, and fault-injection controls on `:3002` using in-memory `fakeModels`.
- **Project Ref**: `backend/test/e2e-server.js`, `README.md:40-44`.
- **Follow-up**: *How does `e2e-server.js` simulate network loss?* **Answer**: Port `:3002` exposes `/block?user=<id>`, `/unblock?user=<id>`, and `/restart` (`collab._resetForTests()` + `io.disconnectSockets(true)`).
- **Misconception**: Thinking `npm start` in `backend/` works without MongoDB.

### Q8. What happens when a document is duplicated?
- **Testing**: Route semantics and data isolation.
- **Short Answer**: `POST /documents/:id/duplicate` flushes live edits, copies `content`, `snippet`, and `wordCount` into a new private document owned by the caller, with fresh version history and empty collaborators.
- **Project Ref**: `backend/src/routes/documentRoutes.js:80-97`.
- **Follow-up**: *Can a viewer duplicate a document?* **Answer**: Yes, `withDocumentAccess("read")` permits any reader to make their own private copy.
- **Misconception**: Assuming comments or collaborators are copied onto the duplicate.

---

## Category B — Technology Selection (Q9–Q16)

### Q9. Why was Quill 2 chosen over ProseMirror/TipTap or Slate?
- **Testing**: Library-architecture fit.
- **Short Answer**: Quill's native Delta format (`{ ops: [...] }`) maps 1:1 to `Y.Text`, allowing a tiny 53-line binding (`yQuill.js`) and direct OT via `quill-delta`.
- **Project Ref**: `frontend/src/lib/yQuill.js`, `frontend/src/lib/drafts.js`.
- **Follow-up**: *What is the main downside of Quill 2?* **Answer**: Extending beyond flat block/inline formats (e.g., nested tables) is harder than in ProseMirror, and Quill mutates the DOM outside React.
- **Misconception**: Claiming Quill was chosen because it is a React component (it is pure imperative DOM).

### Q10. Why Yjs CRDT instead of centralized Operational Transformation (OT) for live editing?
- **Testing**: Distributed collaboration theory.
- **Short Answer**: Yjs merges offline and multi-instance updates deterministically without a single central transform coordinator, natively supports `RelativePosition` anchors, and compacts logs idempotently via `Y.mergeUpdates`.
- **Project Ref**: `backend/src/services/collabService.js`, `frontend/src/lib/collabSession.js`.
- **Follow-up**: *Where DOES the project still use OT?* **Answer**: In `drafts.js:128-133` (`rebaseDraft`), which uses `quill-delta`'s `diff()` and `transform()` for 3-way local draft recovery.
- **Misconception**: Thinking CRDTs and OT cannot coexist in the same app.

### Q11. Why Express 5 instead of Express 4 or Fastify?
- **Testing**: Framework knowledge.
- **Short Answer**: Express 5 (`^5.2.1`) natively catches rejected promises in async route handlers and shares `http.Server` seamlessly with Socket.IO, Helmet, CORS, and `express-rate-limit`.
- **Project Ref**: `backend/package.json`, `backend/src/server.js`.
- **Follow-up**: *Why does Express' error handler still have `try/catch` in routes?* **Answer**: Routes catch locally to log domain-specific context or map custom errors (`DiffTooLargeError`, `FENCE_LOST`) cleanly.
- **Misconception**: Saying Express 5 requires `express-async-errors`.

### Q12. Why use both `redis` (`node-redis`) and `ioredis` in `coordination.js`?
- **Testing**: Deep codebase inspection!
- **Short Answer**: `node-redis` handles standalone `REDIS_URL`, whereas `ioredis` is used for `REDIS_SENTINELS` because `node-redis` lacked a pub/sub-capable Sentinel client with `role: "master"` and `failoverDetector`.
- **Detailed Explanation**: `coordination.js:215-253` wraps `ioredis`'s `rawLock` behind a 4-method adapter (`set`, `eval`, `ping`, `quit`, `disconnect`) so `acquireRemote` and `withRemote` work identically across both libraries.
- **Project Ref**: `backend/src/services/coordination.js:181-253`.
- **Follow-up**: *What `ioredis` pitfall did `supervise()` fix?* **Answer**: `ioredis` moves a client to terminal `"end"` state if disconnected during failover; `supervise()` reconnects ended clients with backoff (`coordination.js:194-212`).
- **Misconception**: Thinking having two Redis libraries was accidental bloat.

### Q13. Why MongoDB instead of PostgreSQL?
- **Testing**: Database selection trade-offs.
- **Short Answer**: MongoDB stores Quill Delta JSON, binary `CollabUpdate` buffers, embedded `collaborators`/`replies`, and TTL-indexed `Session`/`AuthNonce` records natively while offering single-doc atomic `findOneAndUpdate` pipelines with `w:"majority"`.
- **Project Ref**: `backend/src/models/*.js`, `backend/src/services/ownership.js`.
- **Follow-up**: *What trade-off does MongoDB introduce here?* **Answer**: No foreign-key cascades (deleting a doc requires manual `Promise.all` cleanup in `documentRoutes.js:169-173`) and explicit `.populate()` calls.
- **Misconception**: Claiming MongoDB was chosen for multi-document ACID transactions (the codebase relies on single-document atomic ops instead).

### Q14. Why run `puppeteer-core` inside a separate `renderer` container rather than in the backend?
- **Testing**: Security & microservice boundary reasoning.
- **Short Answer**: Isolating Chromium in `ode-renderer` removes browser binaries from the API image and guarantees untrusted document HTML renders inside a networkless container without access to `MONGO_URI`, Redis, or `JWT_SECRET`.
- **Project Ref**: `docker-compose.yml:41-74`, `renderer/server.js`, `backend/src/services/pdfService.js`.
- **Follow-up**: *What happens if `PDF_RENDERER_URL` is unset?* **Answer**: `pdfService.js:64` falls back lazily to in-process `pdfRenderCore.js` (used in local dev/unit tests).
- **Misconception**: Thinking `renderer` is only for CPU offloading (primary driver is SSRF/RCE blast-radius isolation).

### Q15. Why CSS Modules + CSS custom properties instead of Tailwind or styled-components?
- **Testing**: Styling architecture & CSP trade-offs.
- **Short Answer**: CSS Modules compile to static CSS with zero runtime overhead, avoid runtime `<style>` injection (cleaner CSP), and pair with CSS custom properties (`tokens.css`) for instant Dark/Paper page theme switching.
- **Project Ref**: `frontend/src/styles/tokens.css`, `frontend/scripts/gen-csp.js`.
- **Follow-up**: *Why does `gen-csp.js` still allow `'unsafe-inline'` in `style-src`?* **Answer**: Quill and Google Identity Services set inline `style="..."` attributes on DOM elements (`gen-csp.js:11`).
- **Misconception**: Thinking `style-src 'unsafe-inline'` weakens `script-src` (scripts remain strict `'self'` + GIS without `'unsafe-inline'`).

### Q16. Why `transports: ["websocket"]` in `socket.io-client`?
- **Testing**: Load-balancing & transport mechanics.
- **Short Answer**: Disabling HTTP long-polling eliminates multi-request handshake affinity, allowing Nginx to load-balance Socket.IO round-robin without sticky sessions (`ip_hash`).
- **Project Ref**: `frontend/src/TextEditor.js:394`, `deploy/nginx-lb.conf:5-6`.
- **Follow-up**: *When might this fail?* **Answer**: Behind hostile corporate proxies that strip `Upgrade: websocket` headers.
- **Misconception**: Thinking Socket.IO always requires sticky sessions even with WebSocket-only mode.

---

## Category C — System Architecture (Q17–Q24)

### Q17. Walk me through the complete architecture from browser request to database.
- **Testing**: End-to-end architectural fluency.
- **Short Answer**: Browser → Nginx LB (`:8080` web / `:8081` API+WS) → static React Nginx or stateless Express/Socket.IO backends → Redis pub/sub & leases → MongoDB `w:"majority"` → isolated `render-proxy` + `ode-renderer` for PDFs.
- **Project Ref**: `docker-compose.yml`, `deploy/nginx-lb.conf`.
- **Follow-up**: *Why are `/metrics` blocked on port 8081?* **Answer**: `nginx-lb.conf:28` returns `404` publicly so internal monitoring scrapes backends on the private Docker network (or via `METRICS_TOKEN`).
- **Misconception**: Thinking the frontend container proxies API requests (the SPA calls `:8081` directly via `REACT_APP_API_BASE_URL`).

### Q18. How does graceful shutdown prevent data loss during a rolling deployment?
- **Testing**: Lifecycle & operational reliability.
- **Short Answer**: On `SIGTERM`, `server.js:215-240` flips `/ready` to `503`, disconnects sockets, flushes all active `Y.Doc` rooms to MongoDB, drains in-flight locked operations (`coordination.drain`), releases Redis leases, and closes MongoDB before exiting `0`.
- **Project Ref**: `backend/src/server.js:214-240`, `docker-compose.yml:13` (`stop_grace_period: 20s`).
- **Follow-up**: *Why must `io.disconnectSockets(true)` run BEFORE `collab.flushAll()` and `coordination.drain()`?* **Answer**: Disconnecting sockets triggers `leaveCurrentDocument` → `collab.release()` (`session-end` snapshot + compaction), so draining afterwards ensures those snapshot/release locks finish cleanly while Redis is still up.
- **Misconception**: Killing Express before flushing active Yjs rooms.

### Q19. Why does `nginx-lb.conf` configure `/export/` separately from `/`?
- **Testing**: Real production proxy debugging insight!
- **Short Answer**: `export` uses `proxy_next_upstream error timeout` (excluding `http_503`) because `503` from the PDF renderer means "queue busy", not "backend dead"; retrying or counting `503` toward `max_fails` would mark healthy backends down (`nginx-lb.conf:30-43`).
- **Project Ref**: `deploy/nginx-lb.conf:30-43`.
- **Follow-up**: *What happens on `/` for non-export routes?* **Answer**: `proxy_next_upstream error timeout http_502 http_503` retries another backend if a backend is draining (`/ready` / `503`).
- **Misconception**: Putting the same `proxy_next_upstream` rule on all routes.

### Q20. What does `GET /ready` check, and how does it differ from `GET /health`?
- **Testing**: Kubernetes/Docker probe design.
- **Short Answer**: `/health` is a fast liveness check returning `200 { ok: true }` with zero I/O; `/ready` pings MongoDB, verifies Redis lock + subscriber readiness (when configured), and checks `!state.shuttingDown`, returning `503` if any fail.
- **Project Ref**: `backend/src/server.js:97-113`, `coordination.js:304-316`.
- **Follow-up**: *Why does `coordination.ping()` check `redis.sub` readiness in addition to `redis.lock.ping()`?* **Answer**: If `sub` isn't ready, the instance would silently miss cross-instance relays (`coordination.js:309-311`).
- **Misconception**: Putting DB pings inside `/health` (causes container restart loops during transient DB elections).

### Q21. Why does `config/production.js` refuse to boot under `NODE_ENV=production`?
- **Testing**: Fail-closed configuration posture.
- **Short Answer**: To prevent deploying insecure defaults: it aborts if `JWT_SECRET` < 32 chars or is a placeholder, `CLIENT_ORIGIN` is unset or `*`, `GOOGLE_NONCE=off`, or `COOKIE_SAMESITE=none` without `TLS_TERMINATED=1`.
- **Project Ref**: `backend/src/config/production.js`, `backend/src/server.js:251-258`.
- **Follow-up**: *Why doesn't a missing `GOOGLE_CLIENT_ID` crash startup?* **Answer**: `server.js:252` filters it out into a warning so non-auth health checks/tooling can inspect the process while `/auth/google` fails closed with `503`.
- **Misconception**: Assuming missing `GOOGLE_CLIENT_ID` allows unauthenticated logins.

### Q22. How does `clientAddress.js` fix Socket.IO rate limiting behind a load balancer?
- **Testing**: Reverse-proxy networking internals.
- **Short Answer**: Behind Nginx, `socket.handshake.address` is always the LB's internal IP, causing one rate-limit bucket to throttle *all* users; `clientAddress.js` uses `proxy-addr` honoring `TRUST_PROXY` (e.g. `1` hop).
- **Project Ref**: `backend/src/utils/clientAddress.js`, `backend/src/sockets/collaborationSocket.js:58`.
- **Follow-up**: *What happens if `TRUST_PROXY` is unset?* **Answer**: `trustFn` returns `() => false`, ignoring `X-Forwarded-For` so clients cannot spoof IPs.
- **Misconception**: Reading `req.headers['x-forwarded-for']` directly without `TRUST_PROXY` hop validation (trivial IP spoofing vulnerability).

### Q23. How does the backend ensure `Version.versionNumber` uniqueness across instances?
- **Testing**: Concurrency & database constraints.
- **Short Answer**: `versionService.createVersion()` atomically increments `Document.version` (`$inc: { version: 1 }`), assigns `doc.version - 1`, and `VersionSchema` enforces a unique compound index `{ documentId: 1, versionNumber: 1 }`.
- **Project Ref**: `backend/src/services/versionService.js:41-61`, `backend/src/models/Version.js:41`.
- **Follow-up**: *How do legacy Phase 1 databases migrate safely?* **Answer**: Via `backend/scripts/migrate-version-index.js` (`--apply --renumber`), which preserves earliest numbers, renumbers later duplicates, logs to `versionmigrationlog`, and supports `--rollback`.
- **Misconception**: Computing `latestVersion + 1` in JS and saving (race condition under concurrent checkpoints/autosaves).

### Q24. How do REST routes and WebSocket rooms stay consistent?
- **Testing**: Cross-protocol architecture.
- **Short Answer**: `createHttpServer` attaches the Socket.IO server via `app.set("io", io)` (`server.js:169`), letting REST routes broadcast `comments-changed`, `document-restored`, `revalidateDocument`, `closeDocument`, and `endUserSessions` across all instances.
- **Project Ref**: `backend/src/server.js:165-170`, `backend/src/routes/*.js`.
- **Follow-up**: *How does `io.revalidateDocument` reach sockets connected to OTHER backend instances?* **Answer**: Through `io.serverSideEmitWithAck("ode:revalidate", id)` over `@socket.io/redis-adapter` (`collaborationSocket.js:181-197`).
- **Misconception**: Thinking `io.to(room).emit()` only reaches clients on the local Node process.

---

## Category D — Folder & Module Structure (Q25–Q32)

### Q25. Why are there both `backend/src/services/` and `backend/src/routes/`?
- **Testing**: Separation of concerns.
- **Short Answer**: Routes handle HTTP parsing, status codes, and Express middleware; services encapsulate transport-agnostic domain logic reused by both HTTP routes and Socket.IO handlers (`collabService`, `access`, `versionService`).
- **Project Ref**: `backend/src/routes/`, `backend/src/services/`.
- **Follow-up**: *Give an example of a service shared by REST and WebSockets.* **Answer**: `access.js` (`getDocumentAccess`) and `collabService.js` (`flush`, `applyClientUpdate`, `sync`).
- **Misconception**: Putting Mongoose queries directly inside `collaborationSocket.js` everywhere.

### Q26. What is the difference between `backend/test/` and `backend/test/integration/`?
- **Testing**: Test boundary hygiene.
- **Short Answer**: `backend/test/*.test.js` runs in-process against `helpers/fakeModels.js` (no external DB needed); `backend/test/integration/*.test.js` spawns real `mongod` replica sets and `redis-server`/Sentinel clusters.
- **Project Ref**: `backend/test/helpers/fakeModels.js`, `backend/test/integration/mongo.test.js`.
- **Follow-up**: *Name a real bug that `fakeModels.js` hid until real-DB testing caught it.* **Answer**: Missing `ref: "User"` on `Comment.replies.userId` (`Comment.js:40-42`) and `Document.collaborators.userId` (`Document.js:20-22`), because `fakeModels.js` hardcoded `.populate()` lookups!
- **Misconception**: Assuming unit tests with in-memory mocks validate Mongoose `populate()` schemas or Mongo indexes.

### Q27. Why does `renderer/` copy `backend/src/services/pdfRenderCore.js` in its Dockerfile?
- **Testing**: Build context & dependency isolation.
- **Short Answer**: `renderer/server.js` runs standalone with only `puppeteer-core` (`renderer/package.json`), avoiding pulling Express/Mongoose/Yjs into the Chromium container while sharing the exact SSRF/netns core code during local dev (`../backend/src/services/pdfRenderCore`).
- **Project Ref**: `renderer/Dockerfile:17`, `renderer/server.js:10`.
- **Follow-up**: *Why does `backend/Dockerfile` pass `PUPPETEER_SKIP_DOWNLOAD=1 --omit=optional`?* **Answer**: So the API image omits `puppeteer-core` and Chromium entirely.
- **Misconception**: Thinking `renderer/` has its own duplicated copy of rendering logic in Git.

### Q28. What is `backend/src/services/presenceService.js` and is it currently used?
- **Testing**: Dead/legacy code audit accuracy!
- **Short Answer**: It is a 44-line legacy in-memory `activeUsers` map; live presence in `collaborationSocket.js:102-113` actually uses cluster-wide `io.in(documentId).fetchSockets()` instead.
- **Project Ref**: `backend/src/services/presenceService.js`, `backend/src/sockets/collaborationSocket.js:102-113`.
- **Follow-up**: *Why would `presenceService.js` fail in production?* **Answer**: Per-process memory maps cannot see users connected to `backend2`.
- **Misconception**: Claiming `presenceService.js` powers multi-instance presence.

### Q29. What lives inside `backend/load/` vs. `qa/`?
- **Testing**: Verification tooling knowledge.
- **Short Answer**: `backend/load/` runs high-concurrency load, soak, and 12 real-process fault-injection benchmarks (`loadtest.js`, `failures.js`); `qa/` runs Playwright browser smokes and Compose/HA stack end-to-end checks (`stack-smoke.js`, `ha-failover.js`).
- **Project Ref**: `backend/load/failures.js`, `qa/stack-smoke.js`.
- **Follow-up**: *Why does `load/lib.js` disable rate limits by default?* **Answer**: To benchmark backend/Mongo/Redis capacity rather than testing `express-rate-limit` rejections (`keepSocketLimits` opts back in).
- **Misconception**: Confusing unit tests with `qa/` smoke scripts.

### Q30. Where does `frontend/scripts/gen-csp.js` run and why is it dynamic?
- **Testing**: Build-time security config.
- **Short Answer**: It runs during `frontend/Dockerfile` stage 1 (`node scripts/gen-csp.js > ode-csp.inc`) to inject the compiled `REACT_APP_API_BASE_URL` and `REACT_APP_SOCKET_URL` (plus their `ws:`/`wss:` equivalents) into Nginx's `Content-Security-Policy` `connect-src`.
- **Project Ref**: `frontend/scripts/gen-csp.js`, `frontend/Dockerfile:16`.
- **Follow-up**: *Why must `security-headers.inc` be included inside each Nginx `location` block?* **Answer**: Nginx drops inherited server/parent `add_header` directives whenever a `location` defines its own `add_header` (like `Cache-Control`).
- **Misconception**: Putting `add_header` once at `server {}` level and assuming `/static/` keeps CSP headers.

### Q31. Why is `frontend/src/lib/` separated from `frontend/src/components/`?
- **Testing**: Frontend modularity & testability.
- **Short Answer**: `lib/` contains framework-agnostic pure JS engines (`CollabSession`, `yQuill`, `commentAnchor`, `drafts`, `rangeHighlight`, `api`) that can be unit-tested in Jest without mounting React components or Quill DOM.
- **Project Ref**: `frontend/src/lib/`, `frontend/src/__tests__/collab.test.js`.
- **Follow-up**: *Give an example.* **Answer**: `collab.test.js` tests `CollabSession`, `bindQuill`, and `rebaseDraft` using a lightweight `FakeQuill` without rendering `TextEditor`.
- **Misconception**: Stuffing Yjs/draft logic directly inside React component files.

### Q32. What is `frontend/src/components/ui/`?
- **Testing**: UI primitive design.
- **Short Answer**: A small, zero-external-UI-kit library of accessible primitives (`Dialog`/`ConfirmDialog`, `Menu`/`MenuItem`, `ToastProvider`/`useToast`, `Avatar`) styled with `ui.module.css` and `tokens.css`.
- **Project Ref**: `frontend/src/components/ui/`.
- **Follow-up**: *How does `Dialog.js` trap keyboard focus?* **Answer**: Intercepts `Tab`/`Shift+Tab` in capture phase across focusable selectors inside `ref.current` and restores `document.activeElement` (`opener`) on unmount.
- **Misconception**: Assuming Radix UI or Material UI is installed.

---

## Category E — React Internals (Q33–Q40)

### Q33. How do you prevent React re-renders from breaking Quill's DOM toolbar?
- **Testing**: Controlled vs. third-party imperative DOM integration.
- **Short Answer**: `EditorToolbar.js` wraps static toolbar JSX in `export default memo(EditorToolbar)` with stable props (`toolbarRef`, `className`), so React never reconciles the picker DOM Quill constructs inside `toolbarRef`.
- **Project Ref**: `frontend/src/components/EditorToolbar.js:1-57`.
- **Follow-up**: *What happens on React 18 `StrictMode` double-mount in dev?* **Answer**: `TextEditor.js:286-331` saves `pristineToolbar = toolbarEl.innerHTML` and restores it plus clears `container.innerHTML` & `ql-*` classes in the `useEffect` cleanup.
- **Misconception**: Putting `disabled={!canEdit}` props onto buttons inside `EditorToolbar` (would re-render and wipe Quill pickers).

### Q34. Why does `EditorRoute` in `App.js` pass `key={id}` to `<TextEditor key={id} />`?
- **Testing**: React reconciliation & lifecycle mastery.
- **Short Answer**: Passing `key={id}` forces React to fully unmount the old `TextEditor` and mount a clean instance when switching documents via the sidebar, guaranteeing Quill, `CollabSession`, sockets, and timers never leak state across documents.
- **Project Ref**: `frontend/src/App.js:71-74`.
- **Follow-up**: *What happens to an unsaved final edit when switching documents?* **Answer**: `TextEditor`'s cleanup runs `finalFlushRef.current(q)` (saving a backup draft if unsaved), calls `session.sendNow()`, and delays `socket.disconnect()` by 600 ms (`TextEditor.js:567,577`).
- **Misconception**: Thinking React Router automatically remounts a component when only `:id` param changes.

### Q35. Why does `NewDocument` in `App.js` use `const started = useRef(false)`?
- **Testing**: React 18 `StrictMode` side-effect safety.
- **Short Answer**: In development `StrictMode`, effects run twice; `started.current` ensures `POST /documents` is invoked only once instead of creating two blank documents.
- **Project Ref**: `frontend/src/App.js:37-49`.
- **Follow-up**: *Why not use an `AbortController` instead?* **Answer**: Aborting a `POST /documents` HTTP request does not prevent the server from having already created the first document in MongoDB.
- **Misconception**: Relying on `AbortController` to stop server-side side effects of `POST` requests.

### Q36. How did `TextEditor.js` avoid stale closures inside Socket.IO / `CollabSession` callbacks?
- **Testing**: React hooks & ref patterns.
- **Short Answer**: Long-lived callbacks read mutable refs (`quillRef`, `collabRef`, `editableRef`, `epochRef`, `loadCommentsRef`, `recoveryRef`) instead of capturing stale React state variables from initial mount.
- **Project Ref**: `frontend/src/TextEditor.js:122-135,173`.
- **Follow-up**: *Why use `useRef` + `useState` together for `role` / `editableRef`?* **Answer**: `setRole` triggers UI re-renders (banners, Share button), while `editableRef` gives synchronous `onSynced`/`beforeunload` callbacks immediate truth without re-creating the socket effect.
- **Misconception**: Putting `role` or `comments` into the socket `useEffect` dependency array (would tear down and reconnect the WebSocket on every comment or role change).

### Q37. How does `useDocuments` implement optimistic UI updates for starring?
- **Testing**: Optimistic React state + rollback.
- **Short Answer**: `setStar` updates `documents` state immediately, awaits `PUT /documents/:id/star`, and rolls back to `!starred` before rethrowing if the API fails; `DocumentsDashboard` also guards against double-clicks with a `busy[id]` map.
- **Project Ref**: `frontend/src/hooks/useDocuments.js:44-56`, `frontend/src/DocumentsDashboard.js:117-137`.
- **Follow-up**: *Why does `PUT /:id/star` pass `{ timestamps: false }` to Mongoose?* **Answer**: Starring a document is personal and must not bump `updatedAt` ("Last modified") for other collaborators (`documentRoutes.js:106`).
- **Misconception**: Ignoring rollback on optimistic state mutations.

### Q38. Why does `LoginPage.js` poll `window.google.accounts` with `setInterval`?
- **Testing**: Asynchronous third-party script loading.
- **Short Answer**: `<script src="https://accounts.google.com/gsi/client" async defer>` loads asynchronously after React mounts; `useGoogleButton` polls every 100 ms up to 10 s (`tries > 100`), awaits `/auth/nonce`, initializes GIS, renders the button, and checks after 1.5 s if an ad-blocker hid the iframe.
- **Project Ref**: `frontend/src/LoginPage.js:14-68`.
- **Follow-up**: *What bug occurred if `renderButton` ran before `init()` finished fetching the nonce?* **Answer**: Calling `renderButton` before `initialize` caused GIS to silently render an empty container.
- **Misconception**: Assuming `window.google` is always defined on initial `useEffect`.

### Q39. How does `TextEditor.js` compute the Document Outline without blocking typing?
- **Testing**: React performance & debouncing.
- **Short Answer**: `useOutline` (`SidePanel.js:9-52`) debounces `quill.on("text-change")` by 250 ms and scans `quill.getContents().ops` for `op.attributes.header`, recording heading level, text, and character offset.
- **Project Ref**: `frontend/src/components/SidePanel.js:9-52`.
- **Follow-up**: *How are embeds accounted for when computing `index`?* **Answer**: Non-string `op.insert` increments `index` by `1` (`SidePanel.js:20`), keeping jump offsets exact.
- **Misconception**: Parsing HTML DOM `<h1>` tags directly instead of Delta ops.

### Q40. How does `focusComment` prevent jumping to a slightly stale position right after a remote edit?
- **Testing**: Debugging subtle async UI race conditions.
- **Short Answer**: Because `commentsLive` memoization throttles re-resolution by 250 ms (`anchorTick`), clicking a comment calls `withLivePositions([clicked], collabRef.current)` synchronously at click time (`TextEditor.js:873`).
- **Project Ref**: `frontend/src/TextEditor.js:869-880`.
- **Follow-up**: *How was this discovered?* **Answer**: Code comment notes an intermittent failure in `browser-smoke-cluster` right after remote edits.
- **Misconception**: Using `clicked.position` blindly from initial fetch without live CRDT resolution.

---

## Category F — JavaScript & Code Quality (Q41–Q48)

### Q41. Why does `yQuill.js` use `BINDING = { name: "quill-binding" }` and `REMOTE = "remote"`?
- **Testing**: Transaction origin tracking in reactive bindings.
- **Short Answer**: Both `quill.on("text-change")` and `ytext.observe()` fire synchronously/re-entrantly; checking `transaction.origin === BINDING` and `applying` prevents infinite echo loops, while `origin === REMOTE` prevents `CollabSession` from re-sending server updates back to the server.
- **Project Ref**: `frontend/src/lib/yQuill.js`, `frontend/src/lib/collabSession.js:98-101`.
- **Follow-up**: *Why does `yQuill.js` pass `source = "api"` to `quill.updateContents` instead of `"silent"`?* **Answer**: So `TextEditor`'s `counts` and `Outline` listeners see remote text changes (`onText` still ignores it because `source !== "user"`).
- **Misconception**: Thinking `quill.updateContents(..., "silent")` is better (would break live word counts, outline, and page height updates for remote edits!).

### Q42. How does `drafts.js` ensure `{ bold: true, italic: true }` and `{ italic: true, bold: true }` produce the same `baseHash`?
- **Testing**: Canonical serialization & hashing.
- **Short Answer**: `canonical(v)` recursively sorts object keys before `JSON.stringify`, then hashes with 32-bit FNV-1a (`hashContent`) prefixed by byte length (`${str.length}:${h.toString(16)}`).
- **Project Ref**: `frontend/src/lib/drafts.js:80-93`.
- **Follow-up**: *What happens if `localStorage` throws `QuotaExceededError`?* **Answer**: `saveDraft` catches it and returns `false` without throwing (`drafts.js:24-26`), keeping editing uninterrupted.
- **Misconception**: Using `JSON.stringify(delta)` directly (key order differences cause false `stale` warnings).

### Q43. How does `deltaConverters.js` prevent XSS and CSS injection when exporting HTML/PDF?
- **Testing**: Output encoding & sanitization.
- **Short Answer**: `escapeHtml` escapes `& < > "`, `safeUrl` permits only `https:`, `mailto:`, or `data:image/`, `COLOR` regex whitelists hex/`rgb()`/simple names, and `pdfService.buildHtml` strips `http(s)` `<img>` tags into text placeholders while injecting a strict CSP meta tag.
- **Project Ref**: `backend/src/services/deltaConverters.js:8-67`, `backend/src/services/pdfService.js:28-33`.
- **Follow-up**: *Why strip `http(s)` images in PDFs?* **Answer**: Prevents SSRF where Chromium attempts to fetch internal URLs (`pdfService.js:30-31`).
- **Misconception**: Thinking `escapeHtml` on text runs alone blocks `javascript:` hrefs or `style=` injection.

### Q44. Why does `collabService.js` use `Buffer.from(v.buffer, v.byteOffset, v.byteLength)` (`asBytes`)?
- **Testing**: Node `Buffer` / `Uint8Array` memory subtleties.
- **Short Answer**: A `Uint8Array` view might point to a slice inside a larger `ArrayBuffer` (e.g. Socket.IO binary frame); reading `v.buffer` without `byteOffset` and `byteLength` corrupts the Yjs binary update!
- **Project Ref**: `backend/src/sockets/collaborationSocket.js:23-29`.
- **Follow-up**: *What size limit applies to a single Yjs update?* **Answer**: `MAX_UPDATE_BYTES = 8 * 1024 * 1024` (8 MB) in `collabService.js:31` and `maxHttpBufferSize = 10 MB` in Socket.IO.
- **Misconception**: Calling `Buffer.from(view.buffer)` directly (classic Node binary slicing bug).

### Q45. Why are all timers in `collabService`, `coordination`, and `collaborationSocket` `.unref()`'d?
- **Testing**: Node.js event-loop lifecycle.
- **Short Answer**: Calling `timer.unref()` allows Node processes (especially tests and CLI scripts) to exit cleanly without waiting for background sweep, materialize, or renewal intervals to clear.
- **Project Ref**: `backend/src/services/collabService.js:157`, `coordination.js:100`, `collaborationSocket.js:255`.
- **Follow-up**: *Does `unref()` cause shutdown to skip flushing?* **Answer**: No, `SIGTERM` shutdown explicitly awaits `collab.flushAll()` and `coordination.drain()`.
- **Misconception**: Thinking `unref()` cancels a timer.

### Q46. How does `logger.js` prevent accidentally logging document text or secrets?
- **Testing**: Defensive logging practices.
- **Short Answer**: `clean()` strips any key matching `/token|password|secret|authorization|cookie|content|data|update|delta|ops|text|credential|email/i` and truncates strings over 200 characters.
- **Project Ref**: `backend/src/utils/logger.js:9-25`.
- **Follow-up**: *How do tests verify no sensitive data leaks into logs?* **Answer**: `logger.setSink()` captures JSON lines in `security.test.js` and asserts zero emails/tokens/content appear.
- **Misconception**: Relying purely on developers remembering not to log PII.

### Q47. How does `sessions.js` / `server.js` compare bearer tokens like `METRICS_TOKEN` or `RENDERER_TOKEN`?
- **Testing**: Timing side-channel awareness.
- **Short Answer**: Both hash both sides with SHA-256 first (normalizing variable lengths to fixed 32 bytes) and compare via `crypto.timingSafeEqual` (`server.js:66`, `renderer/server.js:15`).
- **Project Ref**: `backend/src/server.js:66`, `renderer/server.js:15`.
- **Follow-up**: *Why hash before `timingSafeEqual`?* **Answer**: `crypto.timingSafeEqual` throws if buffer lengths differ; hashing normalizes length without leaking secret length via early return!
- **Misconception**: Using `===` or checking `a.length === b.length` before `timingSafeEqual` (still leaks length).

### Q48. How does `pdfService.js` validate responses from the remote renderer?
- **Testing**: Zero-trust service-to-service communication.
- **Short Answer**: `renderRemote` treats the response as untrusted: disables redirects (`redirect: "error"`), enforces timeout via `AbortController`, checks HTTP `200`, validates `Content-Type: application/pdf`, enforces `PDF_MAX_BYTES` (50 MB) on both header and body, and verifies the `%PDF-` magic header.
- **Project Ref**: `backend/src/services/pdfService.js:40-62`.
- **Follow-up**: *Why map `503` vs `502/504` differently?* **Answer**: `503` throws `code: "BUSY"` (renderer queue full), while network/502/504 throws `code: "UNAVAILABLE"`, both returning `503` + `Retry-After: 5` to the client.
- **Misconception**: Blindly forwarding whatever bytes a downstream microservice returns.

---

## Category G — Algorithms & Data Structures (Q49–Q56)

### Q49. Explain how Yjs state-vector synchronization works in `yjs-sync`.
- **Testing**: CRDT protocol mechanics.
- **Short Answer**: Each client sends its `Y.encodeStateVector(ydoc)` (`{clientID -> clock}`); the server computes `Y.encodeStateAsUpdate(room.ydoc, clientSV)` (only missing ops) and returns its own `stateVector`, letting the client compute and push `Y.encodeStateAsUpdate(ydoc, serverSV)` back.
- **Project Ref**: `frontend/src/lib/collabSession.js:198-228`, `backend/src/services/collabService.js:189-209`.
- **Follow-up**: *What does `missing.length > 2` check in `collabSession.js:217`?* **Answer**: An empty Yjs v1 update encodes to 2 zero bytes (`0x00, 0x00`); skipping `<= 2` avoids an unnecessary `yjs-update` round-trip when the server already has everything.
- **Misconception**: Thinking `yjs-sync` sends the entire document in both directions every time.

### Q50. Why does `collabService.js` always enforce a trailing `\n` in `seedDelta`?
- **Testing**: Quill Delta & Y.Text invariant.
- **Short Answer**: Quill documents always terminate with `\n` (which carries formatting attributes for the final line). Without it, character indices and final-line formatting drift between Quill and `Y.Text`.
- **Project Ref**: `backend/src/services/collabService.js:45-53,100-101`, `frontend/src/lib/yQuill.js:9-10`.
- **Follow-up**: *Why does line 100 mention `sanitize: false`?* **Answer**: Yjs's `applyDelta(ops)` defaults to `sanitize: true` keeping the trailing newline, whereas `sanitize: false` would strip it.
- **Misconception**: Treating `[{ insert: "" }]` as a valid Quill document state.

### Q51. Explain the 3-way OT merge used in `rebaseDraft()`.
- **Testing**: Operational Transformation mechanics.
- **Short Answer**: `mine = base.diff(draft)` and `theirs = base.diff(current)`; `theirs.transform(mine, true)` transforms the offline user's diff past collaborators' changes so applying the result to `current` preserves both users' edits.
- **Project Ref**: `frontend/src/lib/drafts.js:128-133`, `frontend/src/TextEditor.js:742-748`.
- **Follow-up**: *What happens if `baseContent` was omitted because the doc exceeded `MAX_BASE_LENGTH` (200k chars)?* **Answer**: It falls back to `current.diff(draft)`, replacing server text after first saving a safety checkpoint (`TextEditor.js:734,747`).
- **Misconception**: Thinking Yjs merges a JSON `localStorage` draft (JSON has no Yjs client clocks, so OT on Deltas is required).

### Q52. How do `Y.RelativePosition` comment anchors keep edge typing outside the comment?
- **Testing**: CRDT relative position `assoc` semantics.
- **Short Answer**: `makeAnchor` creates `start` with `assoc = 0` and `end` with `assoc = -1` (`commentAnchor.js:18-19`). Typing at `start` inserts before the anchored character (`start` shifts right); typing at `end` inserts after the last anchored character (`end` stays fixed), while typing inside extends `[start, end)`.
- **Project Ref**: `frontend/src/lib/commentAnchor.js:16-22`, `frontend/src/__tests__/anchor.test.js:23-30`.
- **Follow-up**: *Why do `indexText` and `indexedText` convert embeds to `\uFFFC` / `\u0000`?* **Answer**: Embeds (images) take 1 index slot in Quill and `Y.Text`, whereas `toString()` omits them.
- **Misconception**: Using `assoc = 0` for both `start` and `end` (typing immediately after the commented word would wrongly expand the comment highlight).

### Q53. How do comments survive a version restore if `Y.RelativePosition` only works within one epoch?
- **Testing**: Cross-epoch migration design.
- **Short Answer**: Each comment stores `quote` (up to 400 chars). When `resolveComments` sees `c.anchor.epoch !== room.epoch`, it calls `findQuote(text, c.quote, stored.index)` to locate the nearest matching text and silently upgrades the comment with a new-epoch anchor.
- **Project Ref**: `backend/src/services/collabService.js:471-514`.
- **Follow-up**: *What if the restored version does not contain the quoted text?* **Answer**: It marks `orphaned: true, position: null` and renders the preserved `quote` in the sidebar so discussion history is never lost.
- **Misconception**: Re-using old-epoch `RelativePosition` bytes in a newly seeded `Y.Doc` (new `Y.Doc` has different clientIDs/clocks, so old relative positions fail to resolve).

### Q54. How does `diffService.js` protect the server from DoS on huge comparisons?
- **Testing**: Algorithmic bounding.
- **Short Answer**: Checks `a.length + b.length > 2_000_000` upfront and passes `{ timeout: 4000 }` to `diffWordsWithSpace`, throwing `DiffTooLargeError` (HTTP `413`).
- **Project Ref**: `backend/src/services/diffService.js:4-30`, `backend/src/routes/versionRoutes.js:116`.
- **Follow-up**: *Are formatting-only changes reported in the diff?* **Answer**: No; `diffDeltas` operates on `plainText` (`diffService.js:17-21`).
- **Misconception**: Allowing unbounded Myers diff ($O(ND)$) on arbitrary inputs in the Node event loop.

### Q55. Explain `TokenBucket` complexity and behavior in `utils/tokenBucket.js`.
- **Testing**: Rate-limiting algorithms.
- **Short Answer**: Lazy token bucket using $O(1)$ time/memory: refills `(now - last) / 1000 * refillPerSec` capped at `capacity` on each `take()`, returning `0` if allowed or exact `retryAfterMs` if throttled.
- **Project Ref**: `backend/src/utils/tokenBucket.js`.
- **Follow-up**: *How are Socket.IO rate buckets stored without breaking cross-instance `fetchSockets()`?* **Answer**: Kept in a local `buckets` Map keyed by `socket.id` rather than `socket.data`, keeping `socket.data` JSON-serializable across Redis (`collaborationSocket.js:48-51`).
- **Misconception**: Using `setInterval` timers to refill every user's bucket.

### Q56. Why does `FindReplaceBar` replace matches in reverse order on "Replace All"?
- **Testing**: Index-invalidation awareness.
- **Short Answer**: `[...matches].reverse().forEach(replaceAt)` (`FindReplaceBar.js:86`) replaces from the end of the document backward so changing text length at later indices never invalidates earlier match indices.
- **Project Ref**: `frontend/src/components/FindReplaceBar.js:83-87`.
- **Follow-up**: *How does `replaceAt` preserve bold/italic styling?* **Answer**: Reads `inlineFormatAt(quill, index)` and passes `fmt` into `quill.insertText(index, replacement, fmt, "user")`.
- **Misconception**: Replacing forward without adjusting offsets.

---

## Category H — State Management (Q57–Q64)

### Q57. Explain `CollabSession`'s `generation` counter and why it is critical.
- **Testing**: Asynchronous state-machine safety.
- **Short Answer**: `disconnected()` and `reset(epoch)` increment `this.generation`; async Socket.IO callbacks (`_send`, `sync`) check `if (gen !== this.generation || this.destroyed) return`, preventing stale timeouts/acks from previous connections or epochs from corrupting `inflight` or `synced`.
- **Project Ref**: `frontend/src/lib/collabSession.js:44,131-135,194,201-205,257`.
- **Follow-up**: *What happens to edits made while `synced === false`?* **Answer**: `_local` sets `this.needsPush = true`, and the next `sync()` computes and sends the full state-vector delta.
- **Misconception**: Assuming Socket.IO cancels pending ack callbacks when a socket disconnects.

### Q58. Why does `AuthContext` maintain both React `token` state and module-level `liveToken` in `api.js`?
- **Testing**: React state stability vs. mutable token rotation.
- **Short Answer**: Rotating `token` in React state every 12 minutes would re-trigger `useEffect` hooks in `TextEditor` (tearing down and reconnecting Socket.IO and reloading documents!). Keeping the *live* JWT in `liveToken` lets `api.js` and Socket.IO's `auth` callback use fresh tokens silently while `token` state stays stable for the session.
- **Project Ref**: `frontend/src/AuthContext.js:23,28-30`, `frontend/src/lib/api.js:14-16`, `frontend/src/TextEditor.js:395`.
- **Follow-up**: *Notice line 30: `setToken((prev) => prev || data.token)`!* **Answer**: Yes—once `token` is truthy, subsequent refreshes leave it untouched so downstream effects never re-run!
- **Misconception**: Storing the refreshed JWT in `useState` and passing it into every `useEffect` dependency array.

### Q59. What is `collabMaterializedSeq` vs. `collabHeadSeq` vs. `collabFence` on `Document`?
- **Testing**: Distributed state fields mastery.
- **Short Answer**: `collabFence` is the authoritative monotonic lock generation; `collabHeadSeq` is the advisory highest claimed log sequence under that fence; `collabMaterializedSeq` is the highest `seq` already written to `Document.content`.
- **Project Ref**: `backend/src/models/Document.js:45-51`, `backend/src/services/collabService.js:127-143,337-339`.
- **Follow-up**: *How does `flushInner` know if another backend instance accepted edits that haven't been materialized yet?* **Answer**: It queries the latest `CollabUpdate.seq` for `(documentId, epoch)` and compares `head.seq > doc.collabMaterializedSeq` (`collabService.js:337-338`).
- **Misconception**: Checking only `room.dirty` in local memory (would miss un-materialized edits held on `backend2`).

### Q60. When does `collabService` evict an in-memory `room`?
- **Testing**: Memory management on the backend.
- **Short Answer**: On (1) `release()` when all local sockets leave (`discardRoom` in `finally`), (2) `flushInner()` if a room wasn't already open locally, (3) `startEpochLocked()` / `drop()`, and (4) **immediately** on any invalid update or persistence/fencing error.
- **Project Ref**: `backend/src/services/collabService.js:39-43,257,280,342,394`.
- **Follow-up**: *Why does `release()` take `{ clusterEmpty }`?* **Answer**: Every leaving local group flushes `Document.content` and frees local RAM, whereas `session-end` version snapshot and compaction run only when `io.in(id).fetchSockets()` confirms zero editors remain across the entire cluster (`collaborationSocket.js:128-133`).
- **Misconception**: Keeping every ever-opened `Y.Doc` pinned in server RAM forever.

### Q61. How does `lockContext.js` prevent accidental unfenced writes?
- **Testing**: `AsyncLocalStorage` and fail-closed invariants.
- **Short Answer**: `coordination.withLock` runs callbacks inside `AsyncLocalStorage` (`lockContext.run(docId, lock, fn)`). `fencing.js` reads `lockContext.current(docId)`; if Redis coordination is active (`isEnforcing()`) and a call chain lacks a lock, `holder()` throws `FenceLostError`.
- **Project Ref**: `backend/src/services/lockContext.js`, `backend/src/services/fencing.js:47-52`.
- **Follow-up**: *Can nested locks on TWO different documents coexist in one async call chain?* **Answer**: Yes, `lockContext.run` clones the parent `Map` (`new Map(parent || [])`) so outer document locks remain visible.
- **Misconception**: Passing `fence` explicitly as an argument to every helper function (or failing open if omitted).

### Q62. What does `starredBy` on `Document` look like and how is privacy preserved?
- **Testing**: Data projection & privacy.
- **Short Answer**: `starredBy` is an array of `User` ObjectIds; `documentRoutes.clientView()` strips `starredBy` and returns only a per-caller boolean `starred` (`documentRoutes.js:24-28`).
- **Project Ref**: `backend/src/routes/documentRoutes.js:24-28`, `backend/src/models/Document.js:54`.
- **Follow-up**: *Why use `$addToSet` and `$pull`?* **Answer**: Idempotent atomic array updates safe under concurrent clicks.
- **Misconception**: Returning `starredBy` array to the browser.

### Q63. How does `CollabSession` know everything the user typed is durably saved?
- **Testing**: Client save state accuracy.
- **Short Answer**: `get idle()` is true only when `this.synced && this.inflight === 0 && !this.needsPush && this.outbox.length === 0`. Only when `idle` becomes true does `_maybeIdle()` emit `"saved"` and call `markAcked()` to delete the `localStorage` draft.
- **Project Ref**: `frontend/src/lib/collabSession.js:91-93,160-168`, `frontend/src/TextEditor.js:224-234,420-423`.
- **Follow-up**: *What does `saveNow()` (`Cmd+S`) return?* **Answer**: `collabSession.flush()` returns a Promise resolving `true` once `idleWaiters` fires, or `false` on timeout/offline.
- **Misconception**: Marking `"Saved"` immediately on `socket.emit()` without waiting for MongoDB ack.

### Q64. How does `DocumentsDashboard` persist user preferences without backend user-settings endpoints?
- **Testing**: Client storage separation.
- **Short Answer**: Non-sensitive UI preferences (`ode_view`, `ode_sort`, `ode_layout`, `ode_page`, `ode_sidebar`) live in `localStorage` wrapped in `try/catch`, while credentials are strictly banned from `localStorage`.
- **Project Ref**: `frontend/src/DocumentsDashboard.js:37-50,60-68`, `frontend/src/TextEditor.js:66-79`.
- **Follow-up**: *What happens in Safari Private Mode if `localStorage` throws?* **Answer**: Fallback helpers return defaults silently without crashing the UI.
- **Misconception**: Assuming `localStorage` is completely unused after Phase 6 removed `ode_auth`.

---

## Category I — Rendering & Browser Mechanics (Q65–Q72)

### Q65. How does Find & Replace highlight matches without corrupting Quill's Delta or Yjs history?
- **Testing**: Modern browser APIs + rich-text isolation.
- **Short Answer**: `rangeHighlight.js` converts Quill leaf positions to DOM `Range` objects via `quill.getLeaf()` and registers them on `CSS.highlights` (`::highlight(find-match)` / `::highlight(find-current)`), painting highlights purely in CSS without touching the document model.
- **Project Ref**: `frontend/src/lib/rangeHighlight.js:30-53`, `frontend/src/styles/editor.css`.
- **Follow-up**: *What happens on browsers lacking `CSS.highlights`?* **Answer**: `highlightsSupported` checks feature presence; without it, highlights no-op safely while navigation/replacement still work (`focusComment` also calls `q.setSelection`).
- **Misconception**: Applying `{ background: "yellow" }` via `quill.formatText` for search matches (would broadcast search highlights to all collaborators!).

### Q66. How does `TextEditor` implement "Pages" layout vs. "Flow" layout?
- **Testing**: Responsive DOM measurement.
- **Short Answer**: `ResizeObserver` tracks `canvasWidth`; below `880 px` (`PAGES_MIN_WIDTH`) it automatically switches to `flow`. In `pages` mode, an effect calculates `Math.max(1, Math.ceil((natural + GAP) / (1056 + 32)))` and snaps `quill.root.style.height` to exact `1056 px` (11-inch US Letter at 96 dpi) page multiples, whereas exported PDFs use `format: "A4"` (`pdfRenderCore.js:67`).
- **Project Ref**: `frontend/src/TextEditor.js:165,199-205,668-696`, `backend/src/services/pdfRenderCore.js:67`.
- **Follow-up**: *Why use `1056 px + 32 px`?* **Answer**: Matches the CSS repeating linear-gradient page-gap rhythm in `editor.css`.
- **Misconception**: Rendering separate `<div class="page">` DOM elements per page (incompatible with Quill's single `contenteditable` root).

### Q67. Why does `TextEditor` wrap `quill.root` cleanups manually on unmount?
- **Testing**: Imperative DOM cleanup in React 18.
- **Short Answer**: Quill adds `.ql-container`, `.ql-snow`, DOM children, and converts toolbar `<select>` elements into `.ql-picker` spans; cleanup removes classes and restores `pristineToolbar` so remounting (or `StrictMode`) never duplicates toolbars.
- **Project Ref**: `frontend/src/TextEditor.js:285-332`.
- **Follow-up**: *Why does `VersionViewer`'s `<Preview>` do the same?* **Answer**: `VersionViewer.js:10-22` instantiates a read-only Quill without a toolbar and resets `host.innerHTML` and `host.className` in cleanup.
- **Misconception**: Thinking React removes DOM nodes created imperatively by third-party libraries inside a `ref` on StrictMode re-runs.

### Q68. How do pasted images work in the editor and in exports?
- **Testing**: End-to-end media handling.
- **Short Answer**: Toolbar `imageHandler` caps files at `2.5 MB`, encodes via `FileReader.readAsDataURL`, and embeds them into the Delta; HTML/PDF exports render `data:image/` URIs directly, DOCX notes `[image]`, and Markdown outputs `![image]()`.
- **Project Ref**: `frontend/src/TextEditor.js:289-309`, `backend/src/services/deltaConverters.js`, `backend/src/routes/exportRoutes.js:60-61`.
- **Follow-up**: *Why `2.5 MB`?* **Answer**: Base64 adds ~33% overhead (~3.3 MB), staying safely under Socket.IO's `10 MB` frame limit, `MAX_UPDATE_BYTES` (`8 MB`), and MongoDB's `16 MB` BSON document limit.
- **Misconception**: Assuming images are uploaded to `/uploads` on the backend.

### Q69. How does `TextEditor` warn users before closing a tab with unsaved edits?
- **Testing**: Browser lifecycle hooks.
- **Short Answer**: A `beforeunload` listener checks `unsavedRef.current && editableRef.current`, writes an emergency `localStorage` draft, triggers `session.sendNow()`, and sets `e.returnValue = ""` to prompt the user.
- **Project Ref**: `frontend/src/TextEditor.js:544-557`.
- **Follow-up**: *Why doesn't `sendNow()` wait for an ack?* **Answer**: Browsers tear down pages immediately during unload; the `localStorage` draft acts as the guaranteed backup if the WebSocket frame doesn't land before the socket closes.
- **Misconception**: Thinking `await saveNow()` works synchronously inside `beforeunload`.

### Q70. How are remote cursors colored and cleaned up?
- **Testing**: Realtime awareness UI.
- **Short Answer**: `collaborationSocket.js:13-20` assigns deterministic colors from a 6-color palette by summing character codes of `userId`; `cursor-move` broadcasts `{ cursorId: socket.id, range, user }`, and `leaveCurrentDocument` emits `cursor-remove` when a user disconnects or switches docs.
- **Project Ref**: `backend/src/sockets/collaborationSocket.js:13-20,119,379-388`, `frontend/src/TextEditor.js:513-518`.
- **Follow-up**: *Are cursor positions persisted in MongoDB?* **Answer**: No, they are purely ephemeral socket broadcasts rate-limited at 60 burst / 30 per sec (`collaborationSocket.js:94`).
- **Misconception**: Storing cursor positions inside `Y.Doc` (would pollute `CollabUpdate` log and version history!).

### Q71. How does `TextEditor` avoid sending duplicate `user-typing` or `cursor-move` events on remote changes?
- **Testing**: Quill `source` parameter distinction.
- **Short Answer**: `onText` checks `if (source !== "user") return`, and `onSelection` checks `if (source === "user" && range ...)`, ignoring `"api"` and `"silent"` updates triggered by Yjs sync.
- **Project Ref**: `frontend/src/TextEditor.js:528-538`.
- **Follow-up**: *How long does the typing indicator remain visible?* **Answer**: A 1-second sweep removes entries older than `2500 ms` (`TextEditor.js:520-526`).
- **Misconception**: Triggering typing indicators on `"api"` updates (would echo remote users back as typing locally).

### Q72. How does `App.js` handle `downloadFile` authentication without exposing tokens in query strings?
- **Testing**: Secure file download patterns.
- **Short Answer**: `downloadFile` (`lib/api.js:60-82`) uses `fetch()` with `Authorization: Bearer <token>` (retrying once on `401` after refresh), creates a Blob `ObjectURL`, and clicks a temporary `<a download>` element rather than navigating to `/export/.../pdf?token=...`.
- **Project Ref**: `frontend/src/lib/api.js:60-82`.
- **Follow-up**: *Why is avoiding `?token=` in URLs important?* **Answer**: Query strings leak JWTs into Nginx access logs, browser history, and `Referer` headers.
- **Misconception**: Using `<a href="/export/...">` directly (fails `requireAuth` since access JWT isn't in a cookie).

---

## Category J — Distributed Coordination, Concurrency & Failover (Q73–Q80)

### Q73. Why is a Redis distributed lock (`SET NX PX`) NOT sufficient for correctness by itself?
- **Testing**: Distributed systems fundamentals (Martin Kleppmann's fencing problem).
- **Short Answer**: A Node process holding a Redis lease can pause (GC/CPU stall) longer than the 15 s TTL, or a Redis primary failover can drop an un-replicated lock key, allowing a second instance to acquire the lock while the first still believes it holds it.
- **Project Ref**: `backend/src/services/coordination.js:18-21`, `backend/src/services/fencing.js:7-18`, `backend/test/integration/sentinelPremise.test.js`.
- **Follow-up**: *How does ODE solve this?* **Answer**: With MongoDB's monotonic `Document.collabFence` token + `assertHolder` claim/commit + unique partial index `{documentId, epoch, seq}`.
- **Misconception**: Believing Redlock or `SET NX PX` provides linearizable mutual exclusion across arbitrary process pauses and async replication.

### Q74. Trace what happens if Backend A pauses mid-update, loses its Redis lease, Backend B writes `seq = 5`, and Backend A wakes up and tries to write `seq = 5`.
- **Testing**: Concrete failure-mode trace.
- **Short Answer**: Backend B already incremented `Document.collabFence` (say from 10 → 11) and inserted `seq = 5`. When Backend A wakes up, either `assertHolder` fails with `FENCE_LOST` (`collabFence` 10 != 11) or `CollabUpdate.create` fails with `E11000` duplicate key. Backend A discards its room and returns `{ ok: false, code: "persist" }`.
- **Project Ref**: `backend/src/services/collabService.js:272-296`, `backend/src/services/fencing.js:72-84`, `backend/src/sockets/collaborationSocket.js:357`.
- **Follow-up**: *What if Backend A inserted `seq = 5` BEFORE Backend B ran `acquire()`, and then paused before `assertHolder("append-commit")`?* **Answer**: `append-commit` throws `FENCE_LOST`; Backend A refuses to ack to the sender (`code: "persist"`), cleans up if the epoch moved (`discardDeadEpochRow`), or sets `keptRow = true` returning `{ ok: false, code: "persist", relay: true }` so `collaborationSocket.js:357` still relays the valid idempotent row to peers while the sender re-syncs cleanly.
- **Misconception**: Retrying the write automatically inside the stale backend without re-acquiring a fresh lock + fence.

### Q75. Why does `coordination.js` disable Redis offline queuing on the `lock` client (`disableOfflineQueue: true` / `enableOfflineQueue: false`)?
- **Testing**: Fail-fast vs. buffering under outages.
- **Short Answer**: If the lock client queued commands while Redis was down, operations would hang silently or execute out-of-order after reconnect; failing fast causes `withLock` to fail closed immediately (`coordination.js:187-189,240`).
- **Project Ref**: `backend/src/services/coordination.js:187-190,236-240`.
- **Follow-up**: *Are `pub` and `sub` configured the same way?* **Answer**: `pub` wraps `publish()` in `safePublisher` Proxy so unhandled rejections don't crash Node (`coordination.js:288-302`), while `redis.sub.on("ready")` triggers `io.resyncLocalClients()` after reconnect.
- **Misconception**: Enabling `enableOfflineQueue: true` on distributed lock clients.

### Q76. Why is `readConcernLevel: "majority"` explicitly set in `config/db.js`?
- **Testing**: MongoDB replica set edge cases (`PHASE_5B_VERIFICATION.md`).
- **Short Answer**: With default `"local"` read concern, a soon-to-be-deposed primary could read an uncommitted `CollabUpdate` row written before a partition, treat a client's re-sent update as a duplicate, ack it, and then roll back the row during failover!
- **Project Ref**: `backend/src/config/db.js:9-16`.
- **Follow-up**: *What happens to writes if only 1 of 3 Mongo members is alive?* **Answer**: `w: "majority"` writes block/timeout or fail explicitly (zero false acks) until a 2-of-3 majority returns.
- **Misconception**: Thinking `w: "majority"` alone prevents stale-primary dirty reads.

### Q77. Explain the "Sentinels return too late" failure mode documented in `RUNBOOKS.md` §4 & `failures.js` #12.
- **Testing**: Deep Sentinel operational behavior.
- **Short Answer**: Sentinel refuses to promote a replica whose `master_link_down_time` exceeds `(time since Sentinel saw primary down) + 10 * down-after-milliseconds`. If all Sentinels and the Redis primary die and Sentinels return >14 s later (with 1 s `down-after`), Sentinel logs `-failover-abort-no-good-slave` and stays fail-closed until the old primary restarts.
- **Project Ref**: `RUNBOOKS.md:45`, `backend/load/failures.js:43-49`.
- **Follow-up**: *How does the application behave during that outage?* **Answer**: `/ready` returns `503` and 0 writes are acknowledged (`okAcksDuringTotalCoordinationOutage === 0`).
- **Misconception**: Assuming Redis Sentinel always promotes a replica regardless of outage sequence.

### Q78. How does ODE recover from Redis Pub/Sub dropping a `yjs-update` broadcast during a failover?
- **Testing**: At-most-once pub/sub compensation.
- **Short Answer**: Three independent mechanisms in `collabSession.js` and `collaborationSocket.js`: (1) server emits `"collab-resync"` when `redis.sub` emits `"ready"`, (2) client detects Yjs `pendingStructs`/`pendingDs` gaps and triggers `_resyncSoon()`, (3) 30 s anti-entropy sync on active visible tabs.
- **Project Ref**: `frontend/src/lib/collabSession.js:45-72`, `backend/src/server.js:205-212`, `backend/src/sockets/collaborationSocket.js:204-214`.
- **Follow-up**: *What is the known limitation if a client stayed connected during a Redis outage and `sub` never restarted?* **Answer**: `RUNBOOKS.md` §6 notes it catches up on its next anti-entropy sync (or page reload).
- **Misconception**: Thinking Redis Pub/Sub guarantees at-least-once delivery across disconnects.

### Q79. How does `ownership.js` transfer ownership without overwriting concurrent collaborator changes?
- **Testing**: Atomic MongoDB aggregation pipeline updates.
- **Short Answer**: `Document.findOneAndUpdate` matches `{ _id: documentId, owner: from }` and uses an aggregation pipeline (`$set` + `$filter` + `$concatArrays`) computed server-side from the live `collaborators` array, removing `to` and adding `from` as `"editor"` in one majority write.
- **Project Ref**: `backend/src/services/ownership.js:8-28`, `backend/src/routes/shareRoutes.js:120-162`.
- **Follow-up**: *What HTTP status is returned if two transfer requests race?* **Answer**: The loser matches 0 documents and returns `409 Ownership changed concurrently`.
- **Misconception**: Reading `doc.collaborators` in JS, mutating the array, and calling `doc.save()` (vulnerable to lost updates and double transfers).

### Q80. Why does `fencing.assertHolder` use `{ w: 1 }` for `"append-claim"` and `{ w: "majority" }` for `"append-commit"`?
- **Testing**: Latency vs. durability optimization in distributed consensus.
- **Short Answer**: A claim only checks current ownership before inserting; waiting for majority replication on the claim would stall inserts behind it while majority is unavailable, whereas `acquire()` and `append-commit` are both `w: "majority"`, so a claim on a deposed primary can never produce a client acknowledgement (`fencing.js:78-81`).
- **Project Ref**: `backend/src/services/fencing.js:72-84`.
- **Follow-up**: *What does `$max: { collabHeadSeq: seq }` achieve?* **Answer**: Converts `assertHolder` from a pure read into an atomic conditional write routed to the primary.
- **Misconception**: Thinking `findOne` is sufficient to prove fence ownership in MongoDB.


---

## Category K — Performance & Optimization (Q81–Q88)

### Q81. How does the editor avoid sending one WebSocket message per keystroke?
- **Testing**: Client batching & latency trade-off.
- **Short Answer**: `CollabSession._local` buffers Yjs updates in `this.outbox` for `BATCH_MS = 30` ms and collapses them via `Y.mergeUpdates(this.outbox)` before sending (`collabSession.js:5,116-128`).
- **Project Ref**: `frontend/src/lib/collabSession.js:5,116-128`.
- **Follow-up**: *What happens on page close?* **Answer**: `sendNow()` calls `_flushOutbox()` immediately without waiting for the 30 ms timer.
- **Misconception**: Debouncing typing by 1–2 seconds (would ruin real-time feel).

### Q82. How does the backend avoid rewriting `Document.content` on every `yjs-update`?
- **Testing**: Write amplification mitigation.
- **Short Answer**: Edits append tiny binary rows to `CollabUpdate` immediately, while `scheduleMaterialize()` debounces converting `Y.Text.toDelta()` + updating `Document.content` to `COLLAB_MATERIALIZE_MS = 1000` ms (`collabService.js:149-158`).
- **Project Ref**: `backend/src/services/collabService.js:32,119-158`.
- **Follow-up**: *How do REST readers avoid seeing 1-second stale `Document.content`?* **Answer**: `withDocumentAccess` calls `collab.flush(id)` and `GET /documents` calls `collab.flushFor(ids)` before reading `Document.content` / `snippet`.
- **Misconception**: Thinking `Document.content` can be up to 1 second stale on `GET /documents/:id` or `/export/.../pdf`.

### Q83. Explain the B3 `GET /documents` flush optimization (`flushFor`).
- **Testing**: $O(N)$ scaling fix found in real codebase comments!
- **Short Answer**: Previously, `GET /documents` flushed *every* active room on the backend instance, making a dashboard refresh cost $O(\text{all active rooms})$ locked writes; now it queries visible IDs first and calls `collab.flushFor(ids)` + `.select("-content")` (`documentRoutes.js:39-46`).
- **Project Ref**: `backend/src/routes/documentRoutes.js:39-46`, `backend/src/services/collabService.js:357-360`.
- **Follow-up**: *Why `.select("-content")` on `GET /documents`?* **Answer**: Dashboard cards only show `title`, `snippet`, `wordCount`, `updatedAt`, and `starred`, avoiding megabytes of Delta JSON/base64 images.
- **Misconception**: Returning full document bodies in list endpoints.

### Q84. How does log compaction keep `loadRoom()` fast without blocking?
- **Testing**: Bounded log replay.
- **Short Answer**: Every `COLLAB_COMPACT_EVERY` (`100`) updates or when the cluster room empties, `compactLocked` runs `Y.mergeUpdates()` into a single `CollabUpdate` row at `seq + 1` and deletes the old rows (`collabService.js:161-184`).
- **Project Ref**: `backend/src/services/collabService.js:33,161-184`.
- **Follow-up**: *Why does the merged row take `previousSeq + 1` instead of overwriting `seq = 1`?* **Answer**: So other backend instances running `catchUp()` (`seq > room.seq`) read the merged row cleanly once (idempotent) without missing anything or hitting `E11000`.
- **Misconception**: Deleting old rows before inserting the merged row (would lose the entire epoch on crash!).

### Q85. How does `TextEditor.js` avoid freezing the main thread on large documents?
- **Testing**: UI throttling & bounded computation.
- **Short Answer**: Word counts (`200 ms`), outline (`250 ms`), comment anchors (`250 ms`), Find & Replace (`150 ms`), and `localStorage` drafts (`400 ms`) are all debounced/throttled, while delta hashing stops above `500,000` chars (`MAX_HASH_LENGTH`).
- **Project Ref**: `frontend/src/TextEditor.js:58-60,219-234,625-666`, `SidePanel.js:38-48`, `FindReplaceBar.js:35-45`.
- **Follow-up**: *What happens to draft recovery if a doc exceeds `MAX_BASE_LENGTH` (`200,000`)?* **Answer**: `ackedContentRef` is `null`, so recovery falls back to diffing against current content instead of 3-way OT rebase.
- **Misconception**: Running synchronous `JSON.stringify` + FNV-1a on every `keydown`.

### Q86. How does `pdfRenderCore.js` prevent Chromium OOM crashes under concurrent PDF export bursts?
- **Testing**: Concurrency bounding & backpressure.
- **Short Answer**: An internal semaphore limits active Chromium instances to `PDF_CONCURRENCY` (`2`) and queued requests to `PDF_QUEUE` (`6`) with a `30 s` timeout, rejecting excess requests immediately with `code: "BUSY"` → HTTP `503` + `Retry-After: 5`.
- **Project Ref**: `backend/src/services/pdfRenderCore.js:29-44,71-76`, `backend/src/routes/exportRoutes.js:42-45`.
- **Follow-up**: *What happens to a hung Chromium process after `TIMEOUT_MS`?* **Answer**: `finally` closes `browser` and falls back to `browser.process()?.kill("SIGKILL")` (`pdfRenderCore.js:75`).
- **Misconception**: Launching one Chromium process per incoming HTTP request unboundedly.

### Q87. Why does `backend/load/lib.js` track `genLagMs` (load-generator event-loop lag)?
- **Testing**: Benchmarking rigor.
- **Short Answer**: To detect if the load-generator process itself became CPU-saturated; otherwise generator event-loop stalls masquerade as high server ACK latency (`lib.js:80-81,85`).
- **Project Ref**: `backend/load/lib.js:80-85`, `backend/load/eld-hook.js`.
- **Follow-up**: *What does `eld-hook.js` measure?* **Answer**: Server-side Node event-loop delay inside the target backend instances.
- **Misconception**: Trusting benchmark p99 latency without monitoring the load generator's own saturation.

### Q88. What is the single biggest performance bottleneck if you had to scale to 10,000-page documents with hundreds of images?
- **Testing**: Identifying real architectural bottlenecks (Hypothetical scaling analysis).
- **Short Answer**: Inline base64 images inside `Document.content` / `CollabUpdate` BSON documents (approaching MongoDB's 16 MB BSON cap) and loading the entire `Y.Doc` in RAM/Browser without chunking.
- **Project Ref**: `frontend/src/TextEditor.js:57`, `backend/src/services/collabService.js:31`.
- **Follow-up**: *How would you fix it?* **Answer**: Upload images to S3/GCS via pre-signed URLs and store only image URLs/asset IDs in Quill Deltas (updating `pdfService.js` to fetch only from a trusted internal CDN/allowlist).
- **Misconception**: Claiming MongoDB can store arbitrary-size `CollabUpdate` buffers without hitting the 16 MB BSON limit.

---

## Category L — Browser Internals & Networking (Q89–Q96)

### Q89. How does `AuthContext` prevent multiple open tabs from colliding on `/auth/refresh`?
- **Testing**: Browser concurrency APIs (`Web Locks API`).
- **Short Answer**: `withLock` wraps `refresh()` in `navigator.locks.request("ode-refresh", fn)`, serializing refreshes in browsers supporting Web Locks, and the backend backs it up with a 10 s `REFRESH_GRACE_MS` `409 retry` window.
- **Project Ref**: `frontend/src/AuthContext.js:19,37-55`, `backend/src/services/sessions.js:57-58`.
- **Follow-up**: *Why keep BOTH `navigator.locks` and backend `REFRESH_GRACE_MS`?* **Answer**: Older browsers or separate browser profiles/races may lack Web Locks, and network timing can still overlap cookie updates.
- **Misconception**: Thinking `localStorage` mutexes are reliable across tabs.

### Q90. Why does `frontend/security-headers.inc` set `Cross-Origin-Opener-Policy: same-origin-allow-popups`?
- **Testing**: COOP/COEP browser security headers.
- **Short Answer**: Google Identity Services opens an OAuth sign-in popup/window that communicates back via `postMessage`; strict `same-origin` COOP would sever the window opener reference and break Google Sign-In (`security-headers.inc:6`).
- **Project Ref**: `frontend/security-headers.inc:6`.
- **Follow-up**: *What does `X-Content-Type-Options: nosniff` protect against?* **Answer**: Prevents browsers from MIME-sniffing uploaded/exported content as executable scripts.
- **Misconception**: Setting `Cross-Origin-Opener-Policy: same-origin` blindly on OAuth apps.

### Q91. How does `HistoryPanel` paginate versions without skipping or duplicating items if new snapshots arrive?
- **Testing**: Cursor/keyset vs. offset pagination.
- **Short Answer**: Uses keyset cursor pagination `?before=<versionNumber>` (`filter.versionNumber = { $lt: before }`) sorted `{ versionNumber: -1 }` fetching `limit + 1` rows to compute `hasMore` cleanly (`versionRoutes.js:57-73`).
- **Project Ref**: `backend/src/routes/versionRoutes.js:57-73`, `frontend/src/components/HistoryPanel.js:49,71`.
- **Follow-up**: *Why `limit + 1` instead of running `Version.countDocuments()`?* **Answer**: Avoids a second index/collection count query just to render the "Load older versions" button.
- **Misconception**: Using `?page=2&limit=30` (`skip`), which duplicates items if a new autosave arrives between page loads.

### Q92. How does `CollabSession` handle `antiEntropyMs` when a user leaves a tab backgrounded?
- **Testing**: Browser visibility & power/network efficiency.
- **Short Answer**: The 30 s anti-entropy interval checks `document.hidden` (`collabSession.js:68-71`) and skips polling while the tab is hidden, avoiding wasted WebSocket syncs on idle background tabs.
- **Project Ref**: `frontend/src/lib/collabSession.js:68-72`.
- **Follow-up**: *When does the tab catch up if it missed something while hidden?* **Answer**: Either via `yjs-update` push while connected, `collab-resync`, or when becoming visible on the next tick.
- **Misconception**: Polling `/documents/:id` with HTTP `setInterval` every few seconds.

### Q93. Why does `TextEditor.js` delay `socket.disconnect()` by 600 ms on unmount (`TextEditor.js:577`)?
- **Testing**: WebSocket flush timing on SPA navigation.
- **Short Answer**: Unmount calls `session.sendNow()` immediately before `socket.disconnect()`. Delaying disconnect by 600 ms gives the WebSocket send buffer a window to transmit the final `yjs-update` frame before tearing down the TCP/WS connection.
- **Project Ref**: `frontend/src/TextEditor.js:567,577`.
- **Follow-up**: *What happens if the user closes the entire browser tab instead of navigating inside the SPA?* **Answer**: `setTimeout` won't complete on tab close, so `beforeunload` saves a `localStorage` draft as well.
- **Misconception**: Calling `socket.disconnect()` synchronously right after `socket.emit()` (frequently drops the final frame).

### Q94. Why does `POST /auth/logout` pass `keepalive: true` on `fetch`?
- **Testing**: Fetch lifecycle during page unload/navigation.
- **Short Answer**: `keepalive: true` (`AuthContext.js:81`) instructs the browser to keep the logout HTTP request alive even if the user navigates away or closes the tab immediately after clicking Sign Out.
- **Project Ref**: `frontend/src/AuthContext.js:81`.
- **Follow-up**: *Why does `signOut()` call `logout()` locally without awaiting the fetch?* **Answer**: Immediate UI responsiveness; even if offline, local tokens are cleared immediately while the server revokes sessions when reachable.
- **Misconception**: Blocking UI sign-out until the network round-trip completes.

### Q95. Why does `Avatar.js` set `referrerPolicy="no-referrer"` on profile `<img>` tags?
- **Testing**: Privacy & third-party CDN quirks.
- **Short Answer**: Google profile image URLs (`lh3.googleusercontent.com`) can reject hotlinks or leak internal document URLs (`/documents/<id>`) in the `Referer` header; `no-referrer` protects both privacy and image loading (`Avatar.js:28`).
- **Project Ref**: `frontend/src/components/ui/Avatar.js:28`.
- **Follow-up**: *What fallback renders if `src` is missing?* **Answer**: `initialsOf(name)` inside a deterministic 6-color avatar circle (`colorForId`).
- **Misconception**: Thinking `referrerPolicy` is just boilerplate.

### Q96. Why does `TextEditor.js` call `socket.connect()` manually inside `retryLater()` on `"io server disconnect"` and `connect_error`?
- **Testing**: Socket.IO reconnection edge cases.
- **Short Answer**: Socket.IO stops auto-reconnecting when the server explicitly calls `socket.disconnect(true)` (`"io server disconnect"`) or when a handshake middleware rejects with an error (`rate_limited` or temporary DB outage). `retryLater()` implements capped linear backoff (`min(5000, 1000 * attempt)`) except on `"unauthorized"`, which logs out (`TextEditor.js:458-487`).
- **Project Ref**: `frontend/src/TextEditor.js:458-487`.
- **Follow-up**: *How does a reconnect get a fresh JWT if the old 15-minute access token expired while offline?* **Answer**: `auth: (cb) => cb({ token: getLiveToken() || token })` is a function re-evaluated on every reconnect attempt (`TextEditor.js:395`).
- **Misconception**: Passing a static string `auth: { token }` to `io()` (every reconnect after 15 min fails with `"unauthorized"`).

---

## Category M — Testing & Quality Engineering (Q97–Q104)

### Q97. Why does CI forbid skipped tests in both `backend` and `integration` jobs?
- **Testing**: CI discipline against silent test degradation.
- **Short Answer**: `.github/workflows/ci.yml:27,54` asserts `! grep -E '^# skipped [1-9]'` because integration tests skip themselves if `MONGOD_BIN`/`MONGO_TEST_URI` is missing; failing on skips guarantees CI never goes green by accidentally skipping real DB/Redis suites.
- **Project Ref**: `.github/workflows/ci.yml:20-27,48-54`, `backend/test/integration/mongo.test.js:21-23`.
- **Follow-up**: *Why are `node:test` integration files guarded with `if (!haveDb) test(..., { skip: ... })`?* **Answer**: So local developers running `npm test` without `mongod` installed get explicit visible skips instead of crashes if they target integration files.
- **Misconception**: Ignoring skipped counts in CI green badges.

### Q98. Explain how `fakeModels.js` works and what its blind spots are.
- **Testing**: Mocking limitations.
- **Short Answer**: `fakeModels.js` intercepts `require` for Mongoose models and emulates `find`, `findOneAndUpdate`, `populate`, `select`, `sort`, and `limit` in plain JS arrays, enabling 13 fast unit suites—but it cannot test MongoDB indexes, `E11000` partial filters, `w:"majority"`, or real `.populate()` `ref` schemas.
- **Project Ref**: `backend/test/helpers/fakeModels.js:1-5`, `FINAL_PRODUCT_AUDIT.md` §2 #2.
- **Follow-up**: *How does the project close those blind spots?* **Answer**: With 18 real-database integration suites (`test/integration/`) and Playwright cluster smokes (`qa/`).
- **Misconception**: Thinking 100% unit-test pass rate with mocks proves production DB correctness.

### Q99. How does `frontend/src/__tests__/collab.test.js` test `CollabSession` deterministically?
- **Testing**: Testing async timers & CRDT protocols.
- **Short Answer**: Uses `FakeQuill` + `quill-delta`, a mocked in-memory Socket.IO bus that can inject delays/failures/disconnects, and real `Y.Doc` instances to verify convergence, ack gating, epoch reset, and `rebaseDraft`.
- **Project Ref**: `frontend/src/__tests__/collab.test.js:1-100`.
- **Follow-up**: *Why did `frontend/package.json` need `"transformIgnorePatterns": ["/node_modules/(?!(yjs|lib0)/)"]`?* **Answer**: `yjs` and `lib0` ship ESM modules, which CRA's default Jest config ignores inside `node_modules` unless explicitly whitelisted for Babel transformation.
- **Misconception**: Mocking `yjs` out of frontend tests (would fail to verify actual CRDT behavior).

### Q100. How does `backend/test/helpers/freeze-hook.js` help test distributed lock expiration?
- **Testing**: Deterministic fault injection!
- **Short Answer**: Preloaded when `ODE_FREEZE=1`, it pauses a backend process mid-locked-write (`SIGSTOP` / freeze flag) so `failures.js` #2 can verify that after its 15 s Redis lease expires and it receives `SIGKILL` (or resumes), fencing prevents corruption.
- **Project Ref**: `backend/load/failures.js:22-27`, `backend/test/helpers/freeze-hook.js`.
- **Follow-up**: *Why test a frozen process in addition to a killed process?* **Answer**: A killed process stops executing; a paused process wakes up and *attempts* to execute a stale write—testing the fencing layer!
- **Misconception**: Only testing `SIGKILL` and assuming `fencing.js` is tested.

### Q101. How does `qa/stack-smoke.js` prove a socket landed on a specific backend instance behind Nginx?
- **Testing**: Load-balanced E2E verification.
- **Short Answer**: `socketOn(user, want)` reads `/metrics` `socket_connections_total` on `backend1` and `backend2` before and after opening each WebSocket until the target instance counter increments (`qa/stack-smoke.js:48-59`).
- **Project Ref**: `qa/stack-smoke.js:35-59`.
- **Follow-up**: *Why does `qa/stack-smoke.js` assert `POST` & edits converge across `backend1` and `backend2`?* **Answer**: Proves `@socket.io/redis-adapter`, Redis locks, and MongoDB fencing work end-to-end across separate processes behind Nginx.
- **Misconception**: Running multi-client tests against a single backend process and calling it cluster-tested.

### Q102. What does `qa/browser-comments.js` verify that unit tests missed?
- **Testing**: Real-browser + real-DB integration value.
- **Short Answer**: Multi-instance real-time `comments-changed` propagation, real MongoDB `replies.userId` population (catching the `"Unknown user"` missing `ref` bug), resolve/re-open toggling, and delete confirmation stability during concurrent updates.
- **Project Ref**: `qa/browser-comments.js`, `FINAL_PRODUCT_AUDIT.md` §2.
- **Follow-up**: *What other bug did `browser-comments` expose?* **Answer**: A concurrent `resolve` finishing while the user had the delete confirmation open used to close the confirmation dialog (`SidePanel.js:103`).
- **Misconception**: Treating E2E browser tests as redundant with Jest unit tests.

### Q103. Why does `frontend/src/setupTests.js` polyfill `globalThis.crypto`?
- **Testing**: jsdom test environment internals.
- **Short Answer**: Jest's `jsdom` environment lacked Web Crypto (`crypto.getRandomValues`), which `yjs`/`lib0` requires to generate random CRDT `clientID`s; `setupTests.js:8-11` assigns Node's `require("crypto").webcrypto`.
- **Project Ref**: `frontend/src/setupTests.js:7-11`.
- **Follow-up**: *What error happens without it?* **Answer**: `TypeError: Cannot read properties of undefined (reading 'getRandomValues')` on `new Y.Doc()`.
- **Misconception**: Thinking `Y.Doc` uses `Math.random()`.

### Q104. How does `ci.yml` verify graceful shutdown of Docker containers?
- **Testing**: Automated operational verification in CI.
- **Short Answer**: After `qa/stack-smoke.js` runs `docker compose stop backend1`, CI checks `docker inspect` exit code `=== "0"` AND `redis-cli keys 'ode:lock:*'` is empty (`ci.yml:98-103`).
- **Project Ref**: `.github/workflows/ci.yml:98-103`.
- **Follow-up**: *Why check `ode:lock:*` in Redis?* **Answer**: Proves `coordination.shutdown()` drained and released every held lease cleanly instead of leaving a 15 s stranded lock blocking other instances.
- **Misconception**: Assuming `docker compose stop` worked just because the container eventually stopped (after `stop_grace_period` SIGKILL, exit code would be `137`).

---

## Category N — Accessibility (Q105–Q112)

### Q105. How does `Dialog.js` implement accessible modal dialogs?
- **Testing**: WAI-ARIA modal pattern.
- **Short Answer**: Sets `role="dialog"`, `aria-modal="true"`, `aria-labelledby={titleId}`, auto-focuses `[data-autofocus]` or first focusable element, traps `Tab`/`Shift+Tab`, closes on `Escape` / backdrop click (when `dismissible`), and restores focus to the opening element on unmount.
- **Project Ref**: `frontend/src/components/ui/Dialog.js:12-78`.
- **Follow-up**: *When is `dismissible={false}` used?* **Answer**: `RecoveryDialog.js:25` sets `dismissible={false}` so users explicitly choose "Recover" or "Discard" rather than accidentally dismissing unsaved work with `Escape`.
- **Misconception**: Leaving background elements tab-accessible while a modal is open.

### Q106. How does `Menu.js` support keyboard navigation?
- **Testing**: WAI-ARIA menu button pattern.
- **Short Answer**: Trigger exposes `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`; opening focuses the first enabled `[role^="menuitem"]`; `ArrowDown`/`ArrowUp` wrap through items, `Escape` closes and refocuses the trigger, and `MenuItem` uses `role="menuitemradio"` + `aria-checked` for sort/layout toggles.
- **Project Ref**: `frontend/src/components/ui/Menu.js:12-106`.
- **Follow-up**: *What happens on `Tab` while the menu is open?* **Answer**: Closes without stealing focus (`close(false)`).
- **Misconception**: Using `<div>` click handlers instead of semantic `<button>` and `role="menu"`/`menuitem`.

### Q107. How do `EditorStatus` and `ToastProvider` announce asynchronous status changes to screen readers?
- **Testing**: ARIA live regions.
- **Short Answer**: `EditorStatus` uses `role="status"` + `aria-live="polite"`; `ToastProvider` uses `aria-live="polite"` on the container and `role="alert"` for error toasts vs `role="status"` for info/success (`Toast.js:32-34`).
- **Project Ref**: `frontend/src/components/EditorStatus.js:40`, `frontend/src/components/ui/Toast.js:32-34`.
- **Follow-up**: *Where else is `aria-live="polite"` used?* **Answer**: On typing indicators (`TextEditor.js:996`) and Find & Replace match counts (`FindReplaceBar.js:116`).
- **Misconception**: Using `role="alert"` for non-urgent `"Saved"` updates (interrupts screen reader users constantly).

### Q108. How does `TextEditor` prevent toolbar Undo/Redo/Comment buttons from stealing editor selection?
- **Testing**: ContentEditable focus preservation.
- **Short Answer**: Buttons attach `onMouseDown={(e) => e.preventDefault()}` (`keepFocus` in `TextEditor.js:926,1062-1072`) so clicking them executes the command without blurring Quill's selection range.
- **Project Ref**: `frontend/src/TextEditor.js:926,1062-1073`.
- **Follow-up**: *What backup exists if selection was already blurred (e.g., keyboard navigation)?* **Answer**: `lastRangeRef` caches the last non-null Quill selection so `startComment` can still anchor to it (`TextEditor.js:534,801`).
- **Misconception**: Calling `quill.focus()` inside `onClick` (the selection was already lost on `mousedown`).

### Q109. How are icon-only buttons made accessible across the app?
- **Testing**: Screen reader labeling.
- **Short Answer**: Every icon-only button carries explicit `aria-label` (and `title`), e.g., `aria-label="Close dialog"`, `aria-label="Delete comment by ..."`, `aria-label="Toggle sidebar"` with `aria-pressed`.
- **Project Ref**: `frontend/src/TextEditor.js:956-965`, `SidePanel.js:168`, `ui/Dialog.js:68`.
- **Follow-up**: *What accessibility gap is noted in `FINAL_PRODUCT_AUDIT.md`?* **Answer**: §5 notes no full screen-reader or keyboard-only audit was run across the entire app beyond existing ARIA labels.
- **Misconception**: Relying solely on `title` attributes for accessibility.

### Q110. How does `SidePanel.js` structure its Outline / Comments / History tabs?
- **Testing**: ARIA tablist semantics.
- **Short Answer**: Uses `role="tablist"`, `role="tab"` with `aria-selected` & `aria-controls`, and `role="tabpanel"` with `aria-labelledby` (`SidePanel.js:241-266`).
- **Project Ref**: `frontend/src/components/SidePanel.js:241-266`.
- **Follow-up**: *How did CSS fix the clipped close button on `SidePanel`?* **Answer**: Widened the panel from `300 px` to `336 px` and prevented flex shrinking on the close button (`FINAL_PRODUCT_AUDIT.md` §2 #6).
- **Misconception**: Rendering tabs as plain buttons without `aria-selected` or `tabpanel` linkage.

### Q111. Why does `EditorStatus.js` include icons and text labels rather than color-coded dots alone?
- **Testing**: WCAG color-independent status communication.
- **Short Answer**: Every state pairs a distinct Lucide icon (`Check`, `Loader2`, `CloudOff`, `AlertTriangle`, `Eye`, `Pencil`) with explicit text (`"Saved"`, `"Saving…"`, `"Offline"`, `"Couldn't save"`, `"View only"`), never relying on color alone.
- **Project Ref**: `frontend/src/components/EditorStatus.js:12-37`.
- **Follow-up**: *What extra aid appears on save failure?* **Answer**: An explicit keyboard-accessible `Retry` button (`statusRetry`) calling `collabRef.current.sync()`.
- **Misconception**: Showing only a green/red circle dot.

### Q112. How does `tokens.css` handle screen-reader-only text (`sr-only`)?
- **Testing**: Standard accessible hiding CSS.
- **Short Answer**: `tokens.css:145-154` defines `.sr-only` with `1px x 1px`, `overflow: hidden`, `clip: rect(0,0,0,0)` instead of `display: none` so screen readers still read it.
- **Project Ref**: `frontend/src/styles/tokens.css:145-154`.
- **Follow-up**: *When is `hidden` attribute used vs `sr-only`?* **Answer**: `hidden` in `LoginPage.js:105` hides the empty Google button container visually and from AT while `state === "loading"`.
- **Misconception**: Using `visibility: hidden` or `display: none` for screen-reader labels.

---

## Category O — Security (Q113–Q120)

### Q113. Explain the full Phase 6 token & cookie security model.
- **Testing**: Modern SPA authentication security (XSS + CSRF defense).
- **Short Answer**: 15-minute HS256 access JWT lives *only* in JS module memory (`liveToken`, invisible to `localStorage` leaks); long-lived refresh secret (`sid.secret`) lives in an `HttpOnly`, `Path=/auth`, `SameSite=Lax` (or `Strict`/`None` + `Secure` in prod) cookie rotated atomically with `prevHash` theft revocation.
- **Project Ref**: `backend/src/services/sessions.js`, `frontend/src/AuthContext.js`, `frontend/src/lib/api.js`.
- **Follow-up**: *Why `Path=/auth` on the refresh cookie?* **Answer**: Restricts the browser from sending the refresh cookie on normal API requests, static asset requests, or WebSocket handshakes; it travels *only* to `/auth/refresh` and `/auth/logout`.
- **Misconception**: Putting the refresh token in `localStorage` or sending `Path=/` cookies on every route.

### Q114. How is CSRF prevented on `/auth/refresh` and `/auth/logout`?
- **Testing**: Cookie-endpoint CSRF defense.
- **Short Answer**: `sessions.csrfOk(req)` requires `X-ODE-CSRF: 1` (triggering a CORS preflight that cross-origin forms/simple requests cannot pass) AND verifies `Origin` (when present) matches `allowedOrigins()`.
- **Project Ref**: `backend/src/services/sessions.js:72-77`, `backend/src/server.js:82`.
- **Follow-up**: *Why does `/auth/logout` accept EITHER `csrfOk` OR a valid `Bearer` header?* **Answer**: Allows programmatic API sign-out while still blocking cross-site cookie-only CSRF logouts (`authRoutes.js:133`).
- **Misconception**: Relying solely on `SameSite=Lax` without a custom header or Origin check.

### Q115. How does ODE prevent Google OAuth ID-token replay attacks?
- **Testing**: OIDC nonce verification.
- **Short Answer**: `LoginPage` requests a 32-byte random nonce from `POST /auth/nonce`, which stores `sha256(nonce)` in `AuthNonce` (600 s TTL); Google embeds it in the ID token; `POST /auth/google` consumes it atomically via `AuthNonce.findOneAndDelete({ _id: sha(claim) })` (cluster-wide single use) and enforces `<= 10 min` age + `email_verified === true`.
- **Project Ref**: `backend/src/routes/authRoutes.js:14-64`, `backend/src/models/AuthNonce.js`.
- **Follow-up**: *Why is `audience: process.env.GOOGLE_CLIENT_ID` explicitly checked upfront (`authRoutes.js:32-35`)?* **Answer**: `google-auth-library`'s `verifyIdToken` skips audience validation if `audience` is falsy, which would accept Google tokens issued for *any* third-party app!
- **Misconception**: Thinking `verifyIdToken` fails closed when `GOOGLE_CLIENT_ID` is undefined.

### Q116. Detail all 4 defense-in-depth layers protecting PDF export from SSRF & RCE.
- **Testing**: Deep container & Chromium hardening.
- **Short Answer**: (1) `pdfService.buildHtml` escapes HTML, replaces `http(s)` `<img>` URLs with text, and injects `default-src 'none'; img-src data:`; (2) `pdfRenderCore` disables JS (`setJavaScriptEnabled(false)`), intercepts requests (`data:`/`about:blank` only), and passes `--host-resolver-rules=MAP * ~NOTFOUND --proxy-server=http://127.0.0.1:9`; (3) Linux `unshare -n` empty network namespace (`PDF_NETNS`); (4) Separate `renderer` container on `internal: true` Docker network with read-only rootfs, `cap_drop: ALL`, non-root `10001`.
- **Project Ref**: `backend/src/services/pdfService.js`, `pdfRenderCore.js`, `docker-compose.yml:41-67`.
- **Follow-up**: *Why does `pdfRenderCore` use `--no-sandbox` inside the container?* **Answer**: Non-root containers with `cap_drop: ALL` lack user namespaces for Chrome's SUID sandbox, compensated by the 4 isolation layers above (`pdfRenderCore.js:56`).
- **Misconception**: Relying solely on `page.setRequestInterception` to block SSRF.

### Q117. What happens on `POST /auth/google` if an email already exists without `googleId` vs. linked to a different `googleId`?
- **Testing**: Account takeover / account linking edge cases.
- **Short Answer**: Verified `email` with no `googleId` links cleanly (`byEmail.googleId = googleId`); if `byEmail.googleId && byEmail.googleId !== googleId`, it rejects with `409` (`authRoutes.js:68-78`) rather than hijacking the account!
- **Project Ref**: `backend/src/routes/authRoutes.js:63,68-84`.
- **Follow-up**: *What if two first-time sign-ins for the same user race concurrently?* **Answer**: Catching `e.code === 11000` (unique `googleId`/`email`) falls back to `User.findOne({ googleId })` (`authRoutes.js:82`).
- **Misconception**: Looking up users only by email without verifying `email_verified === true` or conflicting `googleId`.

### Q118. Why does `Session` store `sha256(secret)` instead of the raw secret, and why is `sid` separate?
- **Testing**: Database breach blast-radius reduction.
- **Short Answer**: If MongoDB or backups leak, attackers cannot forge refresh cookies from `refreshHash`; `sid` is a 32-hex lookup key so `Session.findOneAndUpdate` locates the record in $O(1)$ without scanning hashes.
- **Project Ref**: `backend/src/models/Session.js`, `backend/src/services/sessions.js:36-62`.
- **Follow-up**: *Notice `AuthNonce` does the same!* **Answer**: Yes, `AuthNonce._id = sha256(nonce)` (`AuthNonce.js:1-4`).
- **Misconception**: Storing raw refresh tokens in MongoDB.

### Q119. Why does `backend/src/server.js` separate `/auth/refresh` rate limit (`600 / 15m`) from `/auth` (`30 / 15m`)?
- **Testing**: Practical rate-limiting design.
- **Short Answer**: Users behind a shared corporate/university NAT IP refresh sessions every 12 minutes; putting `/auth/refresh` under the strict brute-force `30 / 15m` login limit would lock legitimate users out (`security.test.js:89-97`).
- **Project Ref**: `backend/src/server.js:27-28,127-128`, `backend/test/security.test.js:89-97`.
- **Follow-up**: *Notice the skip predicate on line 128:* `limiter(limits.auth, "sign-in", (req) => req.path === "/refresh")`! **Answer**: Without that skip function, Express would run *both* limiters on `/auth/refresh`.
- **Misconception**: Mounting a global `/auth` rate limiter without excluding `/refresh`.

### Q120. How does `JWT` revocation work immediately on logout across both REST and WebSockets?
- **Testing**: Stateless JWT revocation problem.
- **Short Answer**: `User.tokenVersion` is incremented AND all `Session` rows for that `userId` are deleted (`authRoutes.js:145-147`). Both `requireAuth` and Socket.IO handshake middleware call `sessionState(decoded)` which verifies `Session.exists` and `tv === user.tokenVersion`, while `io.endUserSessions` disconnects live WebSockets across all instances (`collaborationSocket.js:217-230`).
- **Project Ref**: `backend/src/middleware/auth.js:25-34`, `backend/src/routes/authRoutes.js:128-150`.
- **Follow-up**: *Why keep BOTH `Session.exists` AND `tokenVersion`?* **Answer**: Deleting one `Session` (e.g., on refresh-token theft detection) revokes just that compromised browser's access tokens immediately, while bumping `tokenVersion` revokes *all* sessions (including legacy pre-Phase-6 tokens lacking `sid`) on logout.
- **Misconception**: Claiming JWTs cannot be revoked before expiry.

---

## Category P — Engineering Trade-Offs (Q121–Q128)

### Q121. What is the trade-off of `w: "majority"` + `readConcern: "majority"` in `db.js`?
- **Testing**: CAP theorem / PACELC trade-offs.
- **Short Answer**: Guarantees durability across primary crashes/failovers (`CP` for acknowledged writes), at the cost of higher write latency (majority replica RTT) and complete write unavailability if a majority (e.g., 2 of 3 nodes) is unreachable.
- **Project Ref**: `backend/src/config/db.js:4-20`, `RUNBOOKS.md` §3.
- **Follow-up**: *Can an operator weaken it intentionally?* **Answer**: Setting `MONGO_WRITE_CONCERN=1` weakens it and logs a startup warning (`db.js:25`).
- **Misconception**: Thinking you can get zero data loss on `SIGKILL` failover with `w: 1`.

### Q122. What is the trade-off of failing closed when Redis is unreachable vs. falling back to single-instance mode?
- **Testing**: Availability vs. consistency safety.
- **Short Answer**: Falling back to unlocked/single-instance mode on a multi-instance deployment would cause silent split-brain log corruption (`seq` collisions and lost edits). Failing closed preserves data integrity at the expense of temporary write unavailability until Redis recovers.
- **Project Ref**: `backend/src/services/coordination.js:16,23,187-189`, `RUNBOOKS.md` §4.
- **Follow-up**: *How do clients behave during a temporary Redis outage?* **Answer**: Unacknowledged edits remain in `CollabSession` (`needsPush = true`) and `localStorage` drafts, retrying automatically via `sync()` once `/ready` recovers.
- **Misconception**: Thinking automatic fallback to local locking is "resilient".

### Q123. What is the trade-off of `CollabUpdate` epoch deletion on restore vs. keeping all logs forever?
- **Testing**: Storage & timeline complexity trade-offs.
- **Short Answer**: Deleting `< newEpoch` `CollabUpdate` rows keeps storage bounded and prevents old updates from leaking into the restored `Y.Doc`, while pre-restore content remains preserved forever as an immutable `Version` snapshot (`autoSnapshot(..., "pre-restore")`).
- **Project Ref**: `backend/src/services/collabService.js:368-378`, `backend/src/routes/versionRoutes.js:170-192`.
- **Follow-up**: *Could a user still compare the pre-restore state against the restored state?* **Answer**: Yes, because `autoSnapshot` creates a `Version` row right before incrementing `restoreCount`.
- **Misconception**: Thinking deleting `CollabUpdate` deletes user history.

### Q124. What is the trade-off of client-side `localStorage` drafts vs. server-side "draft" endpoints?
- **Testing**: Offline-first resilience.
- **Short Answer**: `localStorage` survives complete network outages, browser crashes, and backend restarts when the server is unreachable, at the cost of being device/browser-local and limited by storage quota (~5 MB).
- **Project Ref**: `frontend/src/lib/drafts.js`, `frontend/src/TextEditor.js:211-234`.
- **Follow-up**: *How does `drafts.js` stay within quota?* **Answer**: `pruneDrafts` caps at 20 drafts and 30 days, and skips storing `baseContent` above `1,000,000` chars.
- **Misconception**: Assuming server autosaves work when the user's Wi-Fi drops.

### Q125. Why does `diffDeltas` compare plain text instead of formatting attributes?
- **Testing**: UX & algorithmic scope trade-offs.
- **Short Answer**: Word-level text diffing (`diffWordsWithSpace`) is fast, readable (`+words / -words`), and easy to pair into inline replacements; diffing arbitrary nested formatting attributes adds visual noise (`VersionViewer.js:52` states this explicitly to users).
- **Project Ref**: `backend/src/services/diffService.js:17`, `frontend/src/components/VersionViewer.js:52`.
- **Follow-up**: *How could formatting diffs be added later?* **Answer**: Run `quill-delta`'s `Delta.diff()` on the two revisions' `ops` and annotate retained characters whose `attributes` changed.
- **Misconception**: Thinking `diffDeltas` missed formatting by accident.

### Q126. Why does `TextEditor` store `ackedHashRef` (FNV-1a) instead of comparing `updatedAt` timestamps alone?
- **Testing**: Distributed clock & timestamp precision edge cases.
- **Short Answer**: Timestamps can fail if a non-content mutation changes `updatedAt` or if clock skew/rounding occurs; `hashContent` fingerprints canonicalized `ops` so `classifyDraft` knows deterministically whether the server's *content* changed since the draft's base (`drafts.js:110-114`).
- **Project Ref**: `frontend/src/lib/drafts.js:77-118`.
- **Follow-up**: *Notice `documentRoutes.js` `PUT /:id/star` uses `{ timestamps: false }` too!* **Answer**: Yes, starring also avoids polluting `updatedAt`.
- **Misconception**: Relying solely on `updatedAt` equality for content merge safety.

### Q127. Why does `logger.js` drop keys matching `content|data|update|email` instead of redacting inside strings?
- **Testing**: Simplicity vs. completeness in logging.
- **Short Answer**: Key-name filtering + 200-char truncation is zero-allocation regex speed and catches structured fields like `{ update, content, email }`; the trade-off is developers must still avoid embedding PII inside `event` names or `err.message`.
- **Project Ref**: `backend/src/utils/logger.js:8-30`.
- **Follow-up**: *How does `/metrics` enforce the same zero-PII rule?* **Answer**: `metrics.js` permits only fixed counter/gauge/histogram names without dynamic user/doc ID labels.
- **Misconception**: Assuming regex scrubbing guarantees PII can never appear inside an arbitrary third-party error message.

### Q128. What is the trade-off of in-process `metrics.js` vs. pushing metrics to StatsD/OTel?
- **Testing**: Observability architecture trade-offs.
- **Short Answer**: Zero external dependencies and instant `/metrics?format=prometheus` scraping per container; the trade-off is counters reset on process restart and Prometheus must scrape each backend instance individually on the internal network.
- **Project Ref**: `backend/src/utils/metrics.js`, `deploy/nginx-lb.conf:28`.
- **Follow-up**: *Why does `nginx-lb.conf` return `404` for `/metrics`?* **Answer**: Prevents public internet scraping of operational counters/memory RSS.
- **Misconception**: Thinking `/metrics` aggregates counts across `backend1` and `backend2` automatically.

---

## Category Q — Debugging & Operations (Q129–Q136)

### Q129. A user opens `/login` and sees "Welcome to Docs" with NO clickable button. How do you debug it?
- **Testing**: Real-world troubleshooting (verified directly in this repository!).
- **Short Answer**: Inspect `LoginPage.js` `useGoogleButton` state (`loading`, `ready`, `blocked`, `failed`, `unconfigured`), DevTools Console (`[GSI_LOGGER]` or `ERR_BLOCKED_BY_CLIENT`), `frontend/.env` (`REACT_APP_GOOGLE_CLIENT_ID`), AdBlocker/Brave Shields, and Google Cloud Console Authorized JavaScript Origins (`http://localhost:3001`). Ensure `setup()` awaits `POST /auth/nonce` and calls `initialize()` *before* `renderButton()`.
- **Project Ref**: `frontend/src/LoginPage.js:14-68`, `frontend/.env`.
- **Follow-up**: *Why did calling `renderButton` synchronously before `await fetch('/auth/nonce')` + `initialize()` fail?* **Answer**: Google Identity Services requires `google.accounts.id.initialize()` to complete before `renderButton()` is called; calling them out of order caused GIS to leave the container empty, which `setup()` now prevents and catches via the 1.5 s `children.length === 0` `blocked` detector.
- **Misconception**: Blaming the backend `/auth/google` route when the GSI button iframe never rendered on the client.

### Q130. `GET /ready` returns `503` with `{"ready":false,"mongo":"up","redis":"down","coordination":"sentinel"}`. How do you diagnose?
- **Testing**: Production runbook execution (`RUNBOOKS.md` §4).
- **Short Answer**: Check Sentinel quorum (`SENTINEL get-master-addr-by-name mymaster`), Redis primary health, and Sentinel logs for `-failover-abort-no-good-slave`. If Sentinels returned too late after the primary died, restart the old Redis primary node.
- **Project Ref**: `RUNBOOKS.md:7-12,40-46`, `backend/src/services/coordination.js:304-316`.
- **Follow-up**: *Why might `redis` say `"down"` even when `redis.lock.ping()` succeeds?* **Answer**: `coordination.ping()` also requires `redis.sub` to be `"ready"` (`reason: "subscriber-not-ready"`).
- **Misconception**: Removing `/ready` check from the load balancer so traffic hits a broken node.

### Q131. Users report seeing `"The server could not store this change"` (`code: "persist"`) after a spike. Where do you look?
- **Testing**: Metrics-driven debugging.
- **Short Answer**: Inspect `/metrics` for `collab_fence_lost_total`, `lock_contended_total`, `lock_fence_acquire_failures_total`, and `collab_persist_failures_total`, plus MongoDB `rs.status()` (did majority fail?) and Redis latency / backend GC pauses exceeding `LOCK_TTL_MS`.
- **Project Ref**: `backend/src/services/collabService.js:283-295`, `coordination.js:55,80,93`, `RUNBOOKS.md` §0.
- **Follow-up**: *If `collab_fence_lost_total` spiked once during a failover and then plateaued, is data corrupted?* **Answer**: No—rising and plateauing during failover proves stale holders were safely fenced out; clients recover via `sync()`.
- **Misconception**: Treating `collab_fence_lost_total > 0` during a failover as a bug rather than expected safety fencing.

### Q132. Why would `Version` index creation fail at startup on an upgraded database, and how do you fix it?
- **Testing**: Database migration runbook (`scripts/migrate-version-index.js`).
- **Short Answer**: Legacy Phase 1 code lacked atomic version allocation, leaving duplicate `(documentId, versionNumber)` rows. Run `node scripts/migrate-version-index.js` to inspect, then `--apply --renumber` to preserve earliest numbers, renumber duplicates, log to `versionmigrationlog`, and build the unique index.
- **Project Ref**: `backend/scripts/migrate-version-index.js`, `backend/src/server.js:188-197`.
- **Follow-up**: *How do you revert if needed?* **Answer**: `node scripts/migrate-version-index.js --rollback`.
- **Misconception**: Running `db.versions.deleteMany(...)` to drop duplicate versions (violates immutable history).

### Q133. A user on `backend1` says they can't see edits made by a user on `backend2`, even though reloading shows them. What broke?
- **Testing**: Pub/Sub vs. durable DB diagnosis.
- **Short Answer**: Durable persistence (`CollabUpdate` in MongoDB) succeeded (proved by reload), while the **real-time relay** (`@socket.io/redis-adapter` pub/sub) dropped or `redis.sub` isn't subscribed (`RUNBOOKS.md` §6). Check `redis_reconnects_total`, `collab_resync_requests_total`, and `redis.sub_state` logs.
- **Project Ref**: `RUNBOOKS.md:53-55`, `backend/src/sockets/collaborationSocket.js:204-214`.
- **Follow-up**: *Why didn't the 30 s anti-entropy sync fix it immediately?* **Answer**: It *does* fix it within 30 s on active visible tabs (`collabSession.js:68-71`), unless the tab is backgrounded (`document.hidden`).
- **Misconception**: Checking MongoDB writes when reload already shows the edits.

### Q134. Why might PDF export work locally (`npm start`) yet fail with `503` in Docker Compose?
- **Testing**: Environment parity & container isolation debugging.
- **Short Answer**: In Compose, `backend` sets `PDF_RENDERER_URL=http://render-proxy:3100`. `503` means either `render-proxy`/`renderer` is unhealthy, `PDF_RENDERER_TOKEN` mismatches `RENDERER_TOKEN`, or `PDF_CONCURRENCY=2` + `QUEUE=6` is saturated.
- **Project Ref**: `docker-compose.yml:33-34,46-98`, `backend/src/services/pdfService.js:41-53`.
- **Follow-up**: *What happens in `nginx-lb.conf` if `/export/` returns `503`?* **Answer**: `nginx-lb.conf:32-43` passes `503` straight back to the browser without marking `backend1`/`backend2` unhealthy.
- **Misconception**: Installing Chromium inside `backend/Dockerfile` instead of debugging `renderer`/`render-proxy`.

### Q135. How do you verify in production logs that no sensitive document text was leaked?
- **Testing**: Security audit verification.
- **Short Answer**: Backend logs emit JSON lines via `logger.js` filtering `content|text|delta|ops|update|token|email`; verifying logs requires checking only structured event names (`collab.update_applied_total`, `documentId`, `epoch`) appear without payload bodies.
- **Project Ref**: `backend/src/utils/logger.js:8-30`.
- **Follow-up**: *Does `renderer/server.js` log HTML?* **Answer**: No—`renderer/server.js:39,42` logs only `bytesIn`, `bytesOut`, `ms`, and truncated error reason.
- **Misconception**: Logging `req.body` in Express error middleware.

### Q136. After restoring from a `mongodump` backup, is anything needed from Redis?
- **Testing**: Disaster recovery architecture (`RUNBOOKS.md` §7).
- **Short Answer**: No; Redis holds only ephemeral locks and pub/sub subscriptions. MongoDB holds all documents, `CollabUpdate` logs, `collabFence` counters, versions, comments, users, and sessions—so starting Redis empty is 100% safe (`RUNBOOKS.md` §7–8).
- **Project Ref**: `RUNBOOKS.md:57-88`, `backend/test/integration/disasterRecovery.test.js`.
- **Follow-up**: *Why must `collabFence` be backed up with `Document`?* **Answer**: So fencing remains monotonic across restores.
- **Misconception**: Trying to coordinate point-in-time snapshots between Redis RDB/AOF and MongoDB oplog.

---

## Category R — Design Decisions (Q137–Q144)

### Q137. Why does `withDocumentAccess` query `"owner collaborators"` first, then flush, then reload?
- **Testing**: Security-driven query ordering (`documentAccess.js:15-18`).
- **Short Answer**: Authorizing *before* `collab.flush(id)` guarantees an unauthenticated or unauthorized user cannot force the backend to acquire distributed locks and run MongoDB flush writes on someone else's document (DoS amplification prevention).
- **Project Ref**: `backend/src/middleware/documentAccess.js:15-18`.
- **Follow-up**: *Why use `"owner collaborators"` projection on the first query?* **Answer**: Avoids loading multi-megabyte `content` before knowing whether the user has access or whether `flush` is about to overwrite `content` anyway.
- **Misconception**: Loading the whole document and flushing before checking `role`.

### Q138. Why does `collaborationSocket.js` store `userId` in `socket.data` and re-check `getDocumentAccess` on every `yjs-update`?
- **Testing**: Defense against stale session authorization.
- **Short Answer**: Even though `revalidateDocument` broadcasts role changes/revocations, pub/sub messages can lag or drop; re-checking `getDocumentAccess` on every `yjs-update` guarantees a removed or downgraded user can never persist a single unauthorized edit (`collaborationSocket.js:323-350`).
- **Project Ref**: `backend/src/sockets/collaborationSocket.js:323-350`.
- **Follow-up**: *Why doesn't `user-typing` or `cursor-move` query MongoDB?* **Answer**: Ephemeral awareness events only check `socket.data.role` in memory and rate buckets to keep cursor latency near zero (`lines 374-388`).
- **Misconception**: Checking access only once on `join-document`.

### Q139. Why does `commentRoutes.js` accept a client-supplied `anchor` instead of always computing it on the server?
- **Testing**: Concurrent-edit UX accuracy.
- **Short Answer**: While the user types their comment text in the sidebar, other collaborators may be editing earlier lines in the document. Capturing `makeAnchor(collabRef.current.ytext, ...)` on the *browser's* `Y.Doc` at selection time pins the anchor to the exact characters the author actually selected (`commentRoutes.js:72-75`, `TextEditor.js:821-827`).
- **Project Ref**: `backend/src/routes/commentRoutes.js:72-93`, `frontend/src/TextEditor.js:821-827`.
- **Follow-up**: *How does the server validate untrusted client anchors?* **Answer**: `collab.validRelative()` verifies base64 shape + byte-for-byte Yjs decode/re-encode round-trip, and checks `sent.epoch === currentEpoch` (returning `409` if restored).
- **Misconception**: Computing relative positions on the server from raw integer `{ index, length }` (races with concurrent edits!).

### Q140. Why does `TextEditor.js` apply a yellow `COMMENT_BG` highlight with `"user"` origin when submitting a comment?
- **Testing**: Legacy compatibility vs. real-time behavior.
- **Short Answer**: Code comment at `TextEditor.js:56` explains it keeps compatibility with existing commented documents; applying it with `"user"` propagates the highlight through Yjs, while `FINAL_PRODUCT_AUDIT.md` §5 notes as a known limitation that the yellow background persists after resolve/delete.
- **Project Ref**: `frontend/src/TextEditor.js:56,830`, `FINAL_PRODUCT_AUDIT.md` §5.
- **Follow-up**: *How would you improve comment highlights without polluting document content?* **Answer**: Replace `q.formatText(..., { background: COMMENT_BG })` with `rangeHighlight.js` (`CSS.highlights.set("comment-active", ...)`), driven by `commentsLive`!
- **Misconception**: Assuming yellow highlights automatically disappear when a comment is deleted.

### Q141. Why did `CollabUpdate` use a *partial* unique index (`partialFilterExpression: { seq: { $type: "number" } }`)?
- **Testing**: Backward-compatible schema evolution.
- **Short Answer**: Phase 3 `CollabUpdate` rows had no `seq` field (`seq: undefined`); a standard unique index would fail on multiple `null` values in the same `(documentId, epoch)` (`CollabUpdate.js:20-27`).
- **Project Ref**: `backend/src/models/CollabUpdate.js:18-27`.
- **Follow-up**: *When is `seq` allocated?* **Answer**: `room.seq + 1` inside the locked `applyClientUpdate` or `compactLocked` path.
- **Misconception**: Creating `{ unique: true }` without `partialFilterExpression` on optional fields.

### Q142. Why does `versionService.autoSnapshot` check `isBlank(content)` and `sameContent(latest.content, content)`?
- **Testing**: Noise reduction in version history.
- **Short Answer**: Prevents cluttering history with empty newly-created documents or duplicate automatic snapshots when nothing changed (`versionService.js:18-19,68-73`), while still allowing explicit user-named checkpoints (`createVersion`).
- **Project Ref**: `backend/src/services/versionService.js:18-20,68-79`.
- **Follow-up**: *Does `session-end` snapshot wait for `VERSION_MIN_INTERVAL_MS` (`5 min`)?* **Answer**: No—only `reason === "autosave"` enforces the 5-minute interval; `session-end` and `pre-restore` snapshot immediately whenever content differs (`versionService.js:74-77`).
- **Misconception**: Thinking autosaves create snapshots every 1 second alongside `materialize()`.

### Q143. Why does `Comment` schema keep `position: { index, length }` alongside `anchor` and `quote`?
- **Testing**: Graceful degradation & backward compatibility.
- **Short Answer**: Supports legacy comments created before `anchor` existed (which `resolveComments` upgrades lazily on `GET /comments/:documentId`), acts as the `hint` offset for `findQuote()` after a restore, and provides a fallback if anchor resolution fails (`Comment.js:17-21`, `collabService.js:509-522`).
- **Project Ref**: `backend/src/models/Comment.js:17-31`, `backend/src/services/collabService.js:501-522`.
- **Follow-up**: *How are legacy comments upgraded?* **Answer**: On read (`GET /comments/:documentId`), `resolveComments` returns `upgrades[]`, and `commentRoutes.js:140-143` writes `{ anchor, quote }` back with `{ timestamps: false }`.
- **Misconception**: Running a blocking offline migration for legacy comment offsets.

### Q144. Why does `e2e-server.js` still emit `ode_auth` tokens into `.e2e-session.json` while Phase 6 forbids `localStorage` tokens?
- **Testing**: Migration path & test harness mechanics.
- **Short Answer**: `AuthContext.js` includes a one-time legacy migration path (`POST /auth/refresh` accepting `Authorization: Bearer <legacy>` when no cookie exists yet, `authRoutes.js:107-112`), allowing `qa/browser-smoke*.js` to seed `localStorage.ode_auth` and immediately exercise the real cookie exchange (`AuthContext.js:38-49`).
- **Project Ref**: `frontend/src/AuthContext.js:38-49`, `backend/src/routes/authRoutes.js:107-112`, `qa/browser-smoke.js:14`.
- **Follow-up**: *How do you turn off legacy token acceptance after the migration window?* **Answer**: Set `LEGACY_TOKENS=off` in production (`production.js:15`, `auth.js:32`, `authRoutes.js:108`).
- **Misconception**: Thinking `ode_auth` in `qa/browser-smoke.js` means the production app still stores JWTs in `localStorage`.

---

## Category S — Real-World Scenarios (Q145–Q152)

### Q145. Scenario: User A edits offline for 10 minutes, User B restores an older version, then User A reconnects. What happens?
- **Testing**: Epoch isolation + draft safety end-to-end.
- **Short Answer**: User A's `join-document` or `yjs-sync` detects `res.restoreCount !== session.epoch` (or receives `code: "stale"`). `handleEpochChange(newEpoch)` stashes User A's offline work as a local draft (`stashRef`), resets `CollabSession` to a fresh `Y.Doc` in `newEpoch`, syncs the restored document, and opens `RecoveryDialog` warning User A that the doc was restored so they can choose to discard or apply their stashed edits explicitly.
- **Project Ref**: `frontend/src/TextEditor.js:249-272,437-445`, `frontend/src/lib/collabSession.js:183,208`.
- **Follow-up**: *Could User A's offline Yjs update accidentally resurrect deleted paragraphs into the restored doc?* **Answer**: Never, because `epoch` mismatch causes the server to refuse `yjs-sync`/`yjs-update` with `"stale"` and `CollabSession.reset()` destroys the old `Y.Doc`.
- **Misconception**: Merging offline Yjs updates across a version restore without epoch gating.

### Q146. Scenario: A user opens the same document in two browser tabs and their 15-minute access JWT expires simultaneously in both tabs.
- **Testing**: Multi-tab cookie rotation race.
- **Short Answer**: Both tabs fire `POST /auth/refresh`. `navigator.locks("ode-refresh")` serializes them in the same browser profile; even if they hit the server concurrently, Tab 1 rotates `refreshHash -> next` and updates the shared cookie jar, while Tab 2 hits `prevHash` within `REFRESH_GRACE_MS` (10 s), receives `409 { retry: true }`, sleeps 800 ms, and retries cleanly with Tab 1's new cookie—without triggering theft revocation!
- **Project Ref**: `frontend/src/AuthContext.js:19,37-55`, `backend/src/services/sessions.js:54-58`.
- **Follow-up**: *What if an attacker actually stole the old cookie and replayed it 5 minutes later?* **Answer**: `rotatedAt` is >10 s ago, so `sessions.rotate` deletes the `Session`, clears the cookie, and `io.endUserSessions` kicks the legitimate user's sockets too so they re-authenticate safely.
- **Misconception**: Revoking sessions immediately on every `prevHash` hit (breaks multi-tab apps).

### Q147. Scenario: An owner transfers ownership to an editor while the editor has the document open in another tab. What happens?
- **Testing**: Live atomic state propagation.
- **Short Answer**: `ownership.js` atomically sets `owner = editor` and moves old owner into `collaborators` as `"editor"` (`w: "majority"`). `shareRoutes.js` calls `revalidate(req, doc._id)`, triggering `io.revalidateDocument` across all instances: old owner receives `role-changed: "editor"` (Share button disappears) and new owner receives `role-changed: "owner"` (Share button + title editing appear live).
- **Project Ref**: `backend/src/services/ownership.js`, `backend/src/routes/shareRoutes.js:120-162`, `collaborationSocket.js:146-164`.
- **Follow-up**: *Can ownership be transferred via `POST /transfer-ownership` to someone who is NOT yet a collaborator?* **Answer**: Yes, `POST /:id/transfer-ownership` accepts any existing `User._id`, whereas `PATCH /:id/share/:userId` requires an existing collaborator (`shareRoutes.js:117,139-163`).
- **Misconception**: Requiring the new owner to reload the page to gain owner controls.

### Q148. Scenario: You need to add a new feature where commenters can edit their own comment text. How would you build it?
- **Testing**: Feature extension design on the actual codebase.
- **Short Answer**: Add `PATCH /comments/:id` using `...forComment("comment")` checking `String(req.comment.userId) === String(req.user.userId)`, sanitize `cleanText(req.body.text)`, save `editedAt`, call `notifyChanged(req, req.doc._id, "edited")`, add edit UI inside `SidePanel.js` `CommentCard` gated by `currentUserId === authorId`, and add unit/integration tests in `commentsWorkflow.test.js` & `commentThreads.test.js`.
- **Project Ref**: `backend/src/routes/commentRoutes.js`, `frontend/src/components/SidePanel.js`.
- **Follow-up**: *Should an owner be able to edit another user's comment text?* **Answer**: No—impersonating/rewriting someone else's comment violates authorship integrity (owners can delete, not rewrite).
- **Misconception**: Allowing `withDocumentAccess("edit")` on comments without checking `req.comment.userId`.

### Q149. Scenario: An operator sees `http_5xx_total` climbing on `/export/:id/pdf` and users complain PDFs fail. What steps do you take?
- **Testing**: Incident triage.
- **Short Answer**: Check if errors are `503` (busy/unavailable) vs `500` (render crash). `curl` `render-proxy:3100/health` and `renderer:3100/health`, inspect `renderer` container logs (`render.failed`), verify `PDF_RENDERER_TOKEN` matches `RENDERER_TOKEN`, and check `renderer` memory/PID limits (`768m`, `256` pids) in `docker-compose.yml`.
- **Project Ref**: `renderer/server.js`, `backend/src/services/pdfService.js`, `docker-compose.yml:46-99`.
- **Follow-up**: *Why does `renderer` have `init: true` in `docker-compose.yml:52`?* **Answer**: Chromium spawns child processes; without an init reaper, zombie children leak until `pids_limit: 256` blocks new renders!
- **Misconception**: Raising `PDF_CONCURRENCY` blindly to 20 inside a `768m` RAM container (causes OOM kills).

### Q150. Scenario: A document is deleted while two users are actively typing in it. What happens?
- **Testing**: Cascade cleanup & live eviction.
- **Short Answer**: `DELETE /documents/:id` (`documentRoutes.js:153-180`) deletes the `Document` (owner-only), calls `io.closeDocument(doc._id)` across all instances (emitting `"document-deleted"` which navigates both browsers back to `/` via `goHome`), and concurrently deletes `Version`, `Comment`, and `CollabUpdate` rows (`collab.drop`).
- **Project Ref**: `backend/src/routes/documentRoutes.js:153-180`, `backend/src/sockets/collaborationSocket.js:166-177,240-245`.
- **Follow-up**: *What if an in-flight `yjs-update` on `backend2` was waiting on `withLock` during deletion?* **Answer**: `loadRoom()` sees `Document.findById(id) === null`, discards the room, and returns `{ ok: false, code: "missing" }`.
- **Misconception**: Leaving orphaned `CollabUpdate` or `Version` rows behind after `Document` deletion.

### Q151. Scenario: You want to deploy ODE behind HTTPS on `https://docs.example.com` and `https://api.example.com`. What env changes are mandatory?
- **Testing**: Production deployment checklist.
- **Short Answer**: Bake `REACT_APP_API_BASE_URL=https://api.example.com` and `REACT_APP_SOCKET_URL=https://api.example.com` into the frontend build (`gen-csp.js` bakes them into CSP); set backend `CLIENT_ORIGIN=https://docs.example.com`, `TLS_TERMINATED=1`, `COOKIE_SAMESITE=none` (cross-site cookie between `docs.` and `api.`), `GOOGLE_NONCE=required`, `LEGACY_TOKENS=off`, `TRUST_PROXY=1`, and add `https://docs.example.com` to Google Cloud Console Authorized JavaScript Origins.
- **Project Ref**: `backend/src/config/production.js`, `backend/src/services/sessions.js:14-16`, `frontend/Dockerfile:9-16`, `RUNBOOKS.md` §10.
- **Follow-up**: *Why is `COOKIE_SAMESITE=none` needed if `docs.example.com` and `api.example.com` are different origins?* **Answer**: Actually `docs.example.com` and `api.example.com` are **same-site** (`example.com`), so `SameSite=Lax` works for top-level/same-site XHR; `SameSite=None` + `Secure` + `TLS_TERMINATED=1` is required only if hosted on completely different eTLD+1 domains (e.g. `myapp.vercel.app` → `api.render.com`).
- **Misconception**: Changing `REACT_APP_*` in `.env` at container runtime without rebuilding the `frontend` Docker image (`README.md:95`).

### Q152. Scenario: A user clicks "Add comment" while offline. Why is the button disabled?
- **Testing**: Offline vs. online UX boundaries.
- **Short Answer**: `TextEditor.js:1071` sets `disabled={!canComment || offline || !hasSelection}` because comments are persisted via `POST /comments` (not inside `Y.Doc`) and validated against `currentEpoch` on the server.
- **Project Ref**: `frontend/src/TextEditor.js:1071`, `backend/src/routes/commentRoutes.js:82-85`.
- **Follow-up**: *Could offline comments be supported later?* **Answer**: Yes, either by storing comments in a `Y.Map` inside `Y.Doc` or queuing them in `localStorage` with `Y.RelativePosition` anchors and flushing on reconnect.
- **Misconception**: Thinking comments travel over Socket.IO `yjs-update`.

---

## Category T — Advanced Architecture & Redesign (Q153–Q160)

### Q153. How would you redesign the backend if a single document routinely had 500 simultaneous editors? (Hypothetical)
- **Testing**: Scaling limits & architectural evolution.
- **Short Answer**: Currently `withLock(documentId)` serializes every `yjs-update` per document globally across Redis + MongoDB (`collabService.js`). At 500 editors on one doc, lock contention becomes the bottleneck. I would shard write ownership by assigning one **sticky leader backend** per active document (consistent hashing + lease), batching multiple editors' updates into one MongoDB `CollabUpdate` append every 50–100 ms (group commit) while broadcasting relays immediately.
- **Project Ref**: `backend/src/services/coordination.js`, `collabService.js`.
- **Follow-up**: *What happens to durability if you batch server-side before ack?* **Answer**: Either delay ack until the 50 ms group-commit flushes to MongoDB (still zero false acks!) or accept bounded window loss.
- **Misconception**: Assuming adding more backend replicas speeds up writes to a *single* locked document.

### Q154. How would you eliminate inline base64 images from `Document.content` and `CollabUpdate`? (Hypothetical)
- **Testing**: Storage & bandwidth redesign.
- **Short Answer**: Add `POST /documents/:id/assets` returning a pre-signed S3 upload URL + immutable asset ID; store `{ insert: { image: "/assets/<id>" } }` in Quill Delta; proxy authorized `GET /assets/:id` checks via `withDocumentAccess("read")`; and let `pdfService.js` inline authorized assets as `data:` URIs right before sending HTML to `ode-renderer` (keeping `renderer` networkless!).
- **Project Ref**: `frontend/src/TextEditor.js:289-309`, `backend/src/services/pdfService.js:28-33`.
- **Follow-up**: *Why inline the image only during `buildHtml()` rather than giving `renderer` S3 access?* **Answer**: Preserves `renderer`'s zero-egress, zero-credentials security boundary!
- **Misconception**: Allowing `ode-renderer` to fetch arbitrary image URLs directly.

### Q155. How would you migrate `frontend` from CRA (`react-scripts 5`) to Vite safely? (Hypothetical)
- **Testing**: Build & security migration planning.
- **Short Answer**: Replace `react-scripts` with `vite` + `@vitejs/plugin-react` + `vitest`; migrate `process.env.REACT_APP_*` to `import.meta.env.VITE_*`; preserve `INLINE_RUNTIME_CHUNK=false` equivalent (Vite emits external module scripts cleanly for `script-src 'self'`); keep `scripts/gen-csp.js`; and verify `yjs`/`quill` bundling and Jest→Vitest mocks (`vi.fn()`).
- **Project Ref**: `frontend/package.json`, `frontend/Dockerfile`, `frontend/scripts/gen-csp.js`.
- **Follow-up**: *Why keep `gen-csp.js`?* **Answer**: Vite still bakes public API/Socket URLs at build time, so Nginx CSP still needs dynamic `connect-src`.
- **Misconception**: Thinking Vite automatically generates Nginx CSP includes.

### Q156. How would you split `TextEditor.js` (1,275 lines) into cleaner maintainable hooks/modules without breaking refs?
- **Testing**: Refactoring large React components safely.
- **Short Answer**: Extract cohesive custom hooks: `useQuillEditor(mountRef, toolbarRef)`, `useCollabConnection(id, quill, ...)` (owning `CollabSession` + socket + `handleEpochChange`), `useDraftRecovery(id, quill)`, `useDocumentComments(id, collabRef)`, and `usePageLayout(quill, effectiveLayout)`. Keep shared mutable refs passed cleanly or encapsulated inside their owning hook.
- **Project Ref**: `frontend/src/TextEditor.js`.
- **Follow-up**: *What is the main risk when splitting effects into hooks?* **Answer**: Changing mount/cleanup ordering between Quill initialization (`mountRef`) and `CollabSession` binding (`bindQuill`).
- **Misconception**: Moving everything into Redux/Context (Quill and `Y.Doc` are high-frequency mutable objects unsuited for Redux action dispatching on every keystroke).

### Q157. How would you add multi-region active-active support? (Hypothetical)
- **Testing**: Geo-distributed systems thinking.
- **Short Answer**: Global synchronous Redis locks + `w:"majority"` across oceans would add 150–300 ms per edit batch. Instead, use regional document home pinning (route a document's WebSockets to its home region), cross-region async read replicas for viewers, or pure edge CRDT relays backed by globally distributed consensus (e.g. Spanner/CockroachDB or regional Kafka + Yjs).
- **Project Ref**: `backend/src/config/db.js`, `backend/src/services/coordination.js`.
- **Follow-up**: *Which existing design choice in ODE helps multi-region migration?* **Answer**: Yjs CRDT updates are already commutative and idempotent across regions.
- **Misconception**: Stretching a 3-node synchronous MongoDB/Redis cluster across US-EU-APAC without latency consequences.

### Q158. How would you support offline document *creation* and library browsing via Service Worker / IndexedDB? (Hypothetical)
- **Testing**: Progressive Web App (PWA) architecture.
- **Short Answer**: Replace `localStorage` drafts (`drafts.js`) with IndexedDB (`y-indexeddb` or custom store) to remove the 5 MB quota; cache the SPA shell via Workbox (compatible with `worker-src 'self'` in `gen-csp.js:17`); queue offline-created docs with client UUIDs and reconcile on reconnect.
- **Project Ref**: `frontend/src/lib/drafts.js`, `frontend/scripts/gen-csp.js:17`.
- **Follow-up**: *Notice `worker-src 'self'` is already in `gen-csp.js`!* **Answer**: Yes, CSP already permits same-origin Service/Web Workers.
- **Misconception**: Caching `/documents` API responses blindly without handling auth logout cache purging.

### Q159. If you had to add TypeScript incrementally without stopping feature work, where would you start?
- **Testing**: Pragmatic TypeScript migration strategy.
- **Short Answer**: Start with shared domain contracts: `frontend/src/lib/` (`api.ts`, `collabSession.ts`, `drafts.ts`, `commentAnchor.ts`) and `backend/src/services/` (`access.ts`, `fencing.ts`, `deltaConverters.ts`) using `allowJs: true`, then type Mongoose schemas and React props (`SidePanel`, `VersionViewer`, `ShareModal`).
- **Project Ref**: `frontend/src/lib/`, `backend/src/services/`.
- **Follow-up**: *Which recent bug would strict typing + schema validation have caught earlier?* **Answer**: `shareRoutes.js` accepting unknown role strings (caught by runtime validation + Zod/TS enum) and `Comment.js` `replies.userId` population shape.
- **Misconception**: Attempting a "big bang" rewrite of all 76+ files in one PR.

### Q160. What would you improve first if rebuilding ODE from scratch knowing everything in `FINAL_PRODUCT_AUDIT.md`?
- **Testing**: Architectural retrospection & engineering maturity.
- **Short Answer**: (1) Replace CRA 5 with Vite + TypeScript to eliminate unmaintained Webpack overrides and catch payload bugs statically; (2) Move images out of Deltas to object storage; (3) Replace `COMMENT_BG` inline formatting with pure `CSS.highlights` overlay ranges so resolving/deleting comments never dirties document text; (4) Add automated accessibility (`axe-core`) and container-image CI verification on a registry-enabled runner.
- **Project Ref**: `FINAL_PRODUCT_AUDIT.md` §5–6, `frontend/package.json`, `frontend/src/TextEditor.js:56,830`.
- **Follow-up**: *What would you KEEP unchanged?* **Answer**: The core Yjs + append-only `CollabUpdate` log + Redis lease + MongoDB `collabFence` architecture, rotating `HttpOnly` refresh sessions, and isolated `ode-renderer` container boundary.
- **Misconception**: Rewriting the battle-tested fencing/CRDT core instead of addressing the actual documented gaps.

---

## Cross-References
- Previous: [Chapter 11 — Testing & Quality Engineering](docs/engineering-handbook/11-testing-and-quality.md)
- Next: [Chapter 13 — Developer Operations & Troubleshooting](docs/engineering-handbook/13-developer-operations.md)

---

# Chapter 13 — Developer Operations & Troubleshooting Guide

## 1. Local Development Setup (`README.md`)

### Prerequisites
- **Node.js 18+** (CI and Docker images use **Node 22**).
- **MongoDB** (local `mongod` or Atlas URI; replica set `rs0` recommended for production).
- **Google OAuth Web Client ID** (Authorized JavaScript Origins must include `http://localhost:3001` and `http://localhost:3000`).
- **Optional**: Redis 7.2+ (only required when running >1 backend instance), Chromium (only required for local PDF export without `PDF_RENDERER_URL`).

### Quick Start
```bash
# 1. Configure environment files
cp backend/.env.example backend/.env      # MONGO_URI, JWT_SECRET, GOOGLE_CLIENT_ID, CLIENT_ORIGIN
cp frontend/.env.example frontend/.env    # REACT_APP_GOOGLE_CLIENT_ID, REACT_APP_API_BASE_URL, REACT_APP_SOCKET_URL

# 2. Start Backend (http://localhost:3000)
cd backend && npm install && npm start

# 3. Start Frontend on port 3001 (avoids port 3000 collision with backend)
cd frontend && npm install && PORT=3001 npm start
```

### Local Browser Smoke Harness (No MongoDB or Google Credentials Required)
```bash
cd frontend && npm run build
cd ../backend && node test/e2e-server.js
# Serves built SPA on http://localhost:3001, API on :3000, fault-control on :3002
# Pre-seeded users saved in backend/test/.e2e-session.json (Ada, Grace, Alan)
```

---

## 2. Production Docker Compose & High-Availability Operations

### Standard Production Topology (`docker-compose.yml`)
```bash
cp .env.example .env   # Set MONGO_ROOT_PASSWORD, MONGO_APP_PASSWORD, REDIS_PASSWORD, JWT_SECRET, PDF_RENDERER_TOKEN
docker compose up -d --build --wait
# Web: http://localhost:8080 | API/WS: http://localhost:8081
```
- **Rolling Restarts**: Always stop one backend at a time with `SIGTERM` (`docker compose stop backend1`) so `server.js` drains connections, flushes rooms, and releases Redis leases cleanly; wait for `GET /ready == 200` before stopping `backend2`.

### High-Availability Overlay (`docker-compose.ha.yml`)
```bash
openssl rand -base64 756 > deploy/ha/mongo-keyfile && chmod 400 deploy/ha/mongo-keyfile
# Add REDIS_SENTINEL_PASSWORD to .env
docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d
```
Deploys 3-member MongoDB replica set `rs0`, 1+2 Redis nodes, and 3 Redis Sentinels (`mymaster`, quorum 2).

### Version Index Migration (`backend/scripts/migrate-version-index.js`)
Before running Phase 4+ code against a Phase 1 database:
```bash
cd backend
node scripts/migrate-version-index.js                    # Inspect only (exit 2 = issues found)
node scripts/migrate-version-index.js --apply            # Create unique index (refuses if duplicates exist)
node scripts/migrate-version-index.js --apply --renumber # Keep earliest, renumber duplicates, log to versionmigrationlog
node scripts/migrate-version-index.js --rollback         # Undo renumbering & drop unique index
```

---

## 3. Debugging Decision Tree

![Production & Development Debugging Decision Tree](docs/engineering-handbook/diagrams/rendered/14-debugging-decision-tree.png)

*Source: [diagrams/mermaid/14-debugging-decision-tree.mmd](docs/engineering-handbook/diagrams/mermaid/14-debugging-decision-tree.mmd)*

---

## 4. Common Errors & Troubleshooting Cookbook

| Symptom | Root Cause | Diagnostic Command / Check | Fix |
|---|---|---|---|
| **Login card shows no Google button / unclickable** | Origin missing in Google Cloud Console, Brave Shields / AdBlocker blocking `accounts.google.com/gsi`, or `REACT_APP_GOOGLE_CLIENT_ID` unset. | Open DevTools Console (`[GSI_LOGGER]` or `ERR_BLOCKED_BY_CLIENT`); check `frontend/.env`. | Disable Shields/AdBlocker on localhost, add `http://localhost:3001` & `http://localhost:3000` to Authorized JavaScript Origins, restart frontend. |
| **API CORS errors or `403 Forbidden` on `/auth/refresh`** | `CLIENT_ORIGIN` mismatch or missing `X-ODE-CSRF: 1` header. | Check `backend/.env` `CLIENT_ORIGIN` includes exact browser origin (`http://localhost:3001`). | Set comma-separated origins in `CLIENT_ORIGIN`; never use `*`. |
| **Production server exits immediately on boot** | `config/production.js` fail-closed check failed. | Read stderr (`Refusing to start in production: ...`). | Ensure `JWT_SECRET` >= 32 chars (non-placeholder), explicit `CLIENT_ORIGIN`, `GOOGLE_NONCE` != `off`, `TLS_TERMINATED=1` if `COOKIE_SAMESITE=none`. |
| **`GET /ready` returns `503` (`redis: "down"`)** | Redis unreachable, Sentinel quorum lost, or `-failover-abort-no-good-slave`. | Check `SENTINEL get-master-addr-by-name mymaster` & `sub.status`. | Restore Redis/Sentinels; if Sentinels returned > `10 * down-after-ms` after primary died, restart old Redis primary (`RUNBOOKS.md` §4). |
| **Edits fail with `code: "persist"` & `collab_fence_lost_total` rises** | Backend paused past `LOCK_TTL_MS`, Redis failover lost lease, or Mongo primary stepped down. | Inspect `/metrics` and Mongo `rs.status()`. | Transient during failover; client `CollabSession` retries automatically via `sync()`. Check host GC/CPU pauses if chronic. |
| **PDF export returns `503`** | `ode-renderer` busy (`PDF_CONCURRENCY=2`, `QUEUE=6`), unreachable, or Chromium missing locally. | `curl render-proxy:3100/health` or check `PUPPETEER_EXECUTABLE_PATH`. | Retry after `Retry-After: 5`; verify `PDF_RENDERER_URL` & `PDF_RENDERER_TOKEN` match `RENDERER_TOKEN`. |
| **Replies show `"Unknown user"`** | Historical schema bug if `replies.userId` lacks `ref: "User"`. | Inspect `Comment.js` line 42. | Verified fixed in `Comment.js` (`ref: "User"` present). |

---

## Cross-References
- Previous: [Chapter 12 — Complete Engineering Interview Preparation](docs/engineering-handbook/12-interview-preparation.md)
- Next: [Chapter 14 — Feature Modification Cookbook](docs/engineering-handbook/14-feature-modification-guide.md)
- Command Sheet: [references/command-reference.md](docs/engineering-handbook/references/command-reference.md)

---

# Chapter 14 — Feature Modification Cookbook

Practical step-by-step engineering recipes grounded in the exact files, functions, and tests of this repository.

## Non-Negotiable Project Invariants (Never Break These)

Before modifying any file, verify your change preserves all 8 system invariants:
1. **Authorize Before Flush/Mutation**: Always run `requireAuth` and `withDocumentAccess` (which checks `"owner collaborators"` *first*) before calling `collab.flush()` or modifying data (`documentAccess.js:15-18`). Strangers must receive `404` (never `403`).
2. **Never Acknowledge Before Majority Persistence**: Socket/REST writes must never return `{ ok: true }` or `2xx` before MongoDB `w: "majority"` persistence succeeds (`collabService.js:276-296`, `db.js`).
3. **Never Run Locked State Mutations Outside `coordination.withLock` + `fencing`**: Any mutation to `CollabUpdate`, `Document.content`, `collabMaterializedSeq`, or `restoreCount` must run inside `withLock(docId)` and guard writes with `fencing.assertHolder` / `fencing.guardedUpdate` (`lockContext.js` fails closed if omitted when Redis is enabled).
4. **Never Reuse a `Y.Doc` Across Epochs**: `Document.restoreCount` defines the epoch. Restores must increment `restoreCount`, delete `< newEpoch` `CollabUpdate` rows, and clients must call `session.reset(newEpoch)` (`collabSession.js:256`).
5. **Keep Quill & `Y.Text` Trailing `\n` and `U+FFFC` Embed Index Alignment**: Quill Deltas always end with `\n` (`seedDelta`), and non-string embeds occupy 1 index slot (`indexText` in `collabService.js:450` and `indexedText` in `rangeHighlight.js:10`).
6. **Never Store Secrets in `localStorage` or Query Strings**: Access JWTs stay in JS RAM (`liveToken` in `lib/api.js`); refresh secrets stay in `HttpOnly`, `Path=/auth` cookies (`sessions.js`).
7. **Keep `EditorToolbar` Isolated from React Re-renders**: `EditorToolbar.js` must stay wrapped in `memo(EditorToolbar)` with stable props so React never overwrites Quill's picker DOM.
8. **Keep PDF Rendering Network-Isolated & Sanitized**: `deltaConverters.js` must escape HTML and restrict URLs; `pdfService.js` must neutralize `http(s)` images and validate `%PDF-` magic bytes from `ode-renderer`.

---

## Recipe 1: Add a New Quill Rich-Text Format (e.g., Superscript/Subscript Alignment or Custom Embed)
- **Inspect**: `frontend/src/components/EditorToolbar.js`, `frontend/src/lib/rangeHighlight.js`, `backend/src/services/collabService.js`, `backend/src/services/deltaConverters.js`, `backend/src/routes/exportRoutes.js`, `backend/test/converters.test.js`.
- **Procedure**:
  1. Add the Quill toolbar button/select inside `EditorToolbar.js` (keeping `memo(EditorToolbar)` intact — **Invariant #7**).
  2. Verify whether `rangeHighlight.js` (`INLINE_FORMATS`) should preserve the attribute during Find & Replace. If adding a *custom non-string embed*, verify `indexText()` (`collabService.js:450`), `indexedText()` (`rangeHighlight.js:10`), and `useOutline()` (`SidePanel.js:20`) all count it as length `1` (**Invariant #5**).
  3. Update `runToHtml` / `deltaToHtml` / `runToMarkdown` in `backend/src/services/deltaConverters.js` (escaping all attributes via `escapeHtml` / `safeUrl` — **Invariant #8**) and `Paragraph` / `TextRun` mapping in `exportRoutes.js:55-80`.
  4. Update `pdfService.js` `CSS` if special PDF styling is required.
- **Tests**: Add assertions to `backend/test/converters.test.js` and `frontend/src/__tests__/collab.test.js` (Delta round-trip through Yjs).
- **Regression Risk**: Forgetting `deltaConverters.js` silently drops formatting in PDF/Markdown exports; unescaped attributes introduce XSS/SSRF in PDF rendering.

---

## Recipe 2: Add a New Document Role Permission or Action
- **Inspect**: `backend/src/services/access.js`, `backend/src/middleware/documentAccess.js`, `backend/src/models/Document.js`, `backend/src/routes/shareRoutes.js`, `backend/src/sockets/collaborationSocket.js`, `frontend/src/lib/collabSession.js`, `frontend/src/ShareModal.js`.
- **Procedure**:
  1. Update `EDIT_ROLES` / `COMMENT_ROLES` or add a helper like `canExport(role)` in `access.js`.
  2. Enforce it in `withDocumentAccess(need)` (`documentAccess.js:24-34`) and inside Socket.IO handlers (`collaborationSocket.js`).
  3. Update `Document.js` `collaborators.role` enum and **both** `POST` (`shareRoutes.js:65`) and `PATCH` (`shareRoutes.js:106`) role whitelists (preserve fail-closed `400` on unknown roles).
  4. Update `ShareModal.js` dropdowns, `TextEditor.js` derived flags (`canEdit`, `canComment`), and `CollabSession.canEdit` (`collabSession.js:87-89`).
- **Tests**: Update `backend/test/roles.test.js` and `frontend/src/__tests__/share.test.js`.
- **Regression Risk**: Failing to enforce server-side in *both* REST routes and `collaborationSocket.js` opens privilege escalation.

---

## Recipe 3: Add a New REST API Endpoint
- **Inspect**: `backend/src/server.js`, `backend/src/routes/*.js`, `backend/src/middleware/auth.js`, `backend/src/middleware/documentAccess.js`.
- **Procedure**:
  1. Add the route in the appropriate `routes/*.js` file (or create a new router and mount it in `server.js:142-147`).
  2. Attach `requireAuth` and `withDocumentAccess("read"|"comment"|"edit"|"owner")` (**Invariant #1** — note: validate `:id` via `mongoose.Types.ObjectId.isValid` consistently; `documentRoutes` `PUT/PATCH/DELETE` & `shareRoutes` return `400`, while `withDocumentAccess` & `versionRoutes` return `404`).
  3. If it mutates state, attach the `write` (or dedicated) `limiter(...)` in `server.js:126-140`, and wrap any collaboration/epoch mutation in `withLock` + `fencing` (**Invariant #3**).
  4. Never trust `userId` from `req.body`; always read `req.user.userId`.
  5. If the route affects live editors (like comments or sharing), emit an event via `req.app.get("io")` (or `io.revalidateDocument` / `io.to(docId).emit(...)`).
- **Tests**: Add route permission + validation tests in `backend/test/api.test.js` (including `401` unauthenticated, `404` stranger).

---

## Recipe 4: Add a New Socket.IO Real-Time Event
- **Inspect**: `backend/src/sockets/collaborationSocket.js`, `frontend/src/lib/collabSession.js`, `frontend/src/TextEditor.js`, `backend/src/utils/tokenBucket.js`.
- **Procedure**:
  1. On the server (`collaborationSocket.js`), inside `io.on("connection")`, validate `payload.documentId === socket.data.documentId`.
  2. Add a `TokenBucket` entry in `buckets.set(socket.id, ...)` if high-frequency (keep buckets in the local `buckets` Map rather than `socket.data` so `socket.data` stays JSON-serializable for cluster `fetchSockets()`!), and re-check `getDocumentAccess` if state-mutating.
  3. Emit via `socket.to(documentId).emit(...)` (automatically fanned out across instances by `@socket.io/redis-adapter`).
  4. On the frontend, subscribe in `CollabSession` (protocol events) or `TextEditor.js` (UI events) and unsubscribe in cleanup (`destroy()` or `socket.off()`).
- **Tests**: Add a `YClient` test in `backend/test/socket.test.js` and `frontend/src/__tests__/collab.test.js`.

---

## Recipe 5: Modify Local Draft Classification or Recovery Behavior
- **Inspect**: `frontend/src/lib/drafts.js`, `frontend/src/components/RecoveryDialog.js`, `frontend/src/TextEditor.js:212-272,363-369,721-764`.
- **Procedure**:
  1. Update `saveDraft`, `classifyDraft`, or `rebaseDraft` in `drafts.js` (keep `PREFIX = "ode_draft_v1:"` or bump version if schema breaks compatibility).
  2. Update `RecoveryDialog.js` copy/buttons if a new recovery verdict kind is added.
  3. Ensure `markAcked()` clears the draft only after `CollabSession.idle` confirms server persistence.
- **Tests**: `frontend/src/__tests__/drafts.test.js` and `frontend/src/__tests__/collab.test.js`.
- **Regression Risk**: Auto-applying a stale draft without creating a pre-recovery checkpoint (`TextEditor.js:734`) risks overwriting collaborators' work silently.

---

## Recipe 6: Modify Snapshot Interval or Compaction Thresholds
- **Inspect**: `backend/src/services/versionService.js`, `backend/src/services/collabService.js`.
- **Procedure**:
  - **Runtime override (no code change)**: Set `VERSION_MIN_INTERVAL_MS` (default `300000` = 5 min), `COLLAB_MATERIALIZE_MS` (default `1000` ms), `COLLAB_COMPACT_EVERY` (default `100` updates).
  - **Code change**: Modify `autoSnapshot` rules in `versionService.js:68-79` or `compactLocked` trigger in `collabService.js:305-311`.
- **Tests**: `backend/test/versions.test.js`, `backend/test/collab.test.js`.

---

## Recipe 7: Add a New Frontend Keyboard Shortcut
- **Inspect**: `frontend/src/TextEditor.js:81-91,892-910`, `frontend/src/components/FindReplaceBar.js`, `frontend/src/components/SidePanel.js`.
- **Procedure**:
  1. Add the shortcut entry to `SHORTCUTS` array (`TextEditor.js:81-91`) so it appears in the Shortcuts dialog (`Cmd/Ctrl+/`).
  2. Add the key check inside `onKey` (`TextEditor.js:893-907`), calling `e.preventDefault()`.
  3. Check conflicts with Quill's built-in shortcuts (`Cmd+B/I/U/K/Z`) and browser shortcuts.

---

## Recipe 8: Add a New Export Format (e.g., Plain Text `.txt` or HTML `.html`)
- **Inspect**: `backend/src/services/deltaConverters.js`, `backend/src/routes/exportRoutes.js`, `frontend/src/TextEditor.js:1021-1030`.
- **Procedure**:
  1. Note `deltaToPlainText` already exists in `deltaConverters.js:178-182`!
  2. Add `router.get("/:id/txt", ...guard, (req, res) => ...)` in `exportRoutes.js` using `attach(res, "text/plain; charset=utf-8", safeFilename(req.doc.title, "txt"))`.
  3. Add `<MenuItem onSelect={() => exportAs("txt", "Plain text")}>` in `TextEditor.js`.
- **Tests**: Add route assertions in `backend/test/api.test.js` and `backend/test/converters.test.js`.

---

## Recipe 9: Update CSP or Nginx Security Headers
- **Inspect**: `frontend/scripts/gen-csp.js`, `frontend/security-headers.inc`, `frontend/nginx.conf`, `deploy/nginx-lb.conf`.
- **Procedure**:
  1. Update directive strings in `gen-csp.js` (e.g. adding a new font or connect origin).
  2. Remember Nginx's `add_header` inheritance trap (`frontend/security-headers.inc:1`): include `ode-security-headers.inc` inside **every** `location` block that sets `Cache-Control` or other headers.
- **Validation**: Rebuild frontend image or test `node frontend/scripts/gen-csp.js` output and verify via `qa/browser-deploy.js`.

---

## Recipe 10: Add a New Operational Metric Counter/Gauge
- **Inspect**: `backend/src/utils/metrics.js`, `backend/src/server.js:116-124`.
- **Procedure**:
  1. Call `metrics.inc("...")`, `metrics.set("...", v)`, or `metrics.observe("...", ms)` in the target service.
  2. **Strict Rule (`metrics.js:3-5`)**: Metric names must be static strings; never embed user IDs, document IDs, or emails into metric names or values so `/metrics` leaks zero PII.
- **Tests**: Add assertions in `backend/test/observability.test.js`.

---

## Cross-References
- Previous: [Chapter 13 — Developer Operations & Troubleshooting Guide](docs/engineering-handbook/13-developer-operations.md)
- Next: [Chapter 15 — Architecture Decision Records (ADRs)](docs/engineering-handbook/15-architecture-decisions.md)

---

# Chapter 15 — Architecture Decision Records (ADRs)

Each ADR below documents an architectural decision **verified directly in the codebase**. Where historical rationale is not recorded in comments, it is labeled as an **Engineering Assessment**.

---

## ADR-001: Yjs CRDT (`Y.Text`) Paired with Quill 2 Deltas
- **Context**: Multiple users edit rich-text documents concurrently and offline, requiring deterministic convergence.
- **Chosen Approach**: Store live state as `Y.Doc` (`ydoc.getText("content")`) on client (`yjs@^13.6.33`) and server (`yjs@^13.6.29`), bridged to Quill 2 via `yQuill.js`.
- **Alternatives**: Centralized Operational Transformation (ShareDB), ProseMirror + `y-prosemirror`, last-write-wins JSON saves.
- **Advantages**: Zero-conflict offline merging; `Y.Text` natively speaks Quill Delta (53-line `yQuill.js`); idempotent updates simplify retries and compaction.
- **Disadvantages**: Deleted character tombstones grow `Y.Doc` size within an epoch; mitigated via `compactLocked()` and `restoreCount` epochs.
- **Consequences**: All rich-text features must map cleanly to Quill Delta `{ ops: [...] }`.

## ADR-002: Append-Only `CollabUpdate` Log + Lazy Materialized `Document.content`
- **Context**: Rebuilding or rewriting the entire `Document.content` JSON on every keystroke does not scale and loses concurrent edits.
- **Chosen Approach**: Persist binary Yjs updates in `CollabUpdate` before ack/relay; lazily materialize `Document.content` every `1000 ms` and synchronously (`flush`) before REST reads/exports/restores (`collabService.js`).
- **Alternatives**: Write full `Document.content` on every edit; keep edits only in Redis/RAM and flush periodically.
- **Advantages**: Small fast majority writes on every edit batch; zero data loss on process `SIGKILL`; fast dashboard queries (`select("-content")`).
- **Disadvantages**: Extra read complexity (`flushInner` checks `CollabUpdate` head `seq > collabMaterializedSeq`).

## ADR-003: Advisory Redis Leases + Durable MongoDB Fencing (`collabFence` + Unique `seq`)
- **Context** (`coordination.js`, `fencing.js`, `B2_VERIFICATION.md`): A single-node or Sentinel Redis lease can be lost on failover or outlived by a paused Node process.
- **Chosen Approach**: 3-layer coordination: (1) local Promise queue, (2) Redis `SET NX PX` lease (fail-closed on Redis outage), (3) MongoDB `$inc collabFence` (`w: "majority"`) carried via `AsyncLocalStorage` (`lockContext.js`) + `assertHolder` claim/commit + unique partial index `{ documentId, epoch, seq }`.
- **Alternatives**: Redis Redlock alone; MongoDB-only distributed locks.
- **Advantages**: Survives process freezes, clock skew, and Redis failovers without split-brain log corruption.
- **Disadvantages**: Requires extra MongoDB round-trips (`acquire`, `assertHolder` claim/commit) per locked batch.

## ADR-004: Explicit `w: "majority"`, `journal: true`, `readConcern: "majority"`
- **Context** (`config/db.js:3-12`): Cluster defaults can be weakened (`w: 1`) or return uncommitted reads from a deposed primary.
- **Chosen Approach**: Hardcode majority write/read concern and journaling in `connectionOptions()`.
- **Consequences**: When a replica set loses majority (e.g., 1 of 3 members left), durable writes fail explicitly rather than risking silent rollback on election.

## ADR-005: Collaboration Epochs (`restoreCount`) for Document Restores
- **Context** (`CollabUpdate.js`, `versionRoutes.js`, `collabSession.js`): Restoring an older version cannot simply apply a CRDT update if offline clients hold old-epoch edits that would resurrect deleted text or corrupt state.
- **Chosen Approach**: `Document.restoreCount` acts as an epoch counter. Restores atomically increment `restoreCount`, drop `< newEpoch` `CollabUpdate` rows, broadcast `document-restored`, and clients destroy/recreate a fresh `Y.Doc`.
- **Advantages**: Clean timeline isolation; stale clients receive `code: "stale"` and stash unsaved edits as local drafts.
- **Disadvantages**: Active clients experience a brief reset + resync; comments require quote-based re-anchoring across epochs (`findQuote`).

## ADR-006: In-Memory Access JWT + Rotating `HttpOnly` Refresh Cookie
- **Context** (`AuthContext.js`, `sessions.js`): Pre-Phase-6 stored 7-day JWTs in `localStorage`, exposing credentials to XSS and preventing instant server-side revocation.
- **Chosen Approach**: 15-minute access JWT held only in JS module variable `liveToken`; refresh secret stored in `HttpOnly`, `Path=/auth`, `SameSite=Lax` cookie rotated atomically with `prevHash` theft detection and 10 s `REFRESH_GRACE_MS` multi-tab grace; CSRF header `X-ODE-CSRF: 1` + `Origin` check.
- **Alternatives**: Long-lived `localStorage` JWT; server-side cookie for every API request (would require CSRF tokens on all routes + WebSocket cookie forwarding).

## ADR-007: Isolated Chromium PDF Renderer Container (`ode-renderer`)
- **Context** (`pdfService.js`, `pdfRenderCore.js`, `renderer/server.js`, `docker-compose.yml`): Rendering user-authored HTML in Chromium inside the API container exposes Mongo/Redis secrets and network access to potential Chromium/SSRF vulnerabilities.
- **Chosen Approach**: Strip `puppeteer-core`/Chromium from production backend image; delegate HTML-to-PDF rendering over `render-proxy` to `ode-renderer` on an `internal: true`, `gateway_mode_ipv4=isolated` network with read-only rootfs, `cap_drop: ALL`, JS disabled, `data:`-only interception, and optional `unshare -n` netns.
- **Disadvantages**: Adds 2 containers (`render-proxy`, `renderer`) to the Compose topology.

## ADR-008: WebSocket-Only Socket.IO Transport (No HTTP Long-Polling)
- **Context** (`TextEditor.js:394`, `deploy/nginx-lb.conf:5`): Long-polling requires sticky sessions (`ip_hash`) at the load balancer.
- **Chosen Approach**: Client configures `transports: ["websocket"]`, allowing Nginx to use plain round-robin load balancing across `backend1`/`backend2`.
- **Potential Future Reconsideration**: Enterprise networks with restrictive HTTP proxies blocking WebSocket upgrades might require enabling polling + sticky sessions.

## ADR-009: `Y.RelativePosition` Comment Anchors with `U+FFFC` Embed Alignment
- **Context** (`commentAnchor.js`, `collabService.js:446-468`): Integer offsets break under concurrent editing, and `ytext.toString()` ignores image embeds (which occupy 1 index in Quill and `Y.Text`).
- **Chosen Approach**: Encode `Y.RelativePosition` (`start` assoc `0`, `end` assoc `-1`) and compute `indexText` mapping non-string embeds to `\uFFFC`.
- **Engineering Assessment**: Eliminates off-by-N comment drift after images and keeps anchors pinned across arbitrary concurrent edits.

## ADR-010: Fail-Closed Security & Configuration Guards
- **Context**: Silent fallbacks (to unlocked mode when Redis dies, to `editor` role on unknown invite roles, to weak secrets in prod, or to `403` leaking doc existence) cause catastrophic security/integrity bugs.
- **Chosen Approach**: Fail closed on `productionProblems()`, Redis unavailability, missing `lockContext`, unknown roles (`400`), and unauthorized document IDs (`404`).

---

## Cross-References
- Previous: [Chapter 14 — Feature Modification Cookbook](docs/engineering-handbook/14-feature-modification-guide.md)
- Next: [Chapter 16 — Glossary](docs/engineering-handbook/16-glossary.md)

---

# Chapter 16 — Comprehensive Glossary

## 1. Project-Specific Terminology

- **Collaboration Epoch (`restoreCount`)**: A monotonically increasing integer (`Document.restoreCount`, default `0`) tracking major timeline resets. Every `CollabUpdate`, `CollabSession`, and `Comment.anchor` carries its epoch; restoring an older version increments `restoreCount` so stale edits from an earlier timeline can never merge back in.
- **Materialized View (`Document.content`)**: A snapshot of `Y.Text` converted to Quill Delta JSON stored on the `Document` model, updated asynchronously (`COLLAB_MATERIALIZE_MS = 1000`) during typing and synchronously (`collab.flush()`) before REST reads/exports/restores.
- **Fencing Token (`Document.collabFence`)**: A monotonically increasing counter in MongoDB incremented on every distributed lock acquisition (`fencing.acquire()`). Every durable mutation checks `collabFence == mine` so a paused process whose Redis lease expired cannot corrupt newer state.
- **Claim & Commit (`assertHolder`)**: Two MongoDB checks bracketing a `CollabUpdate` insert (`collabService.js:276-278`): an advisory `w:1` claim before insert and a durable `w:"majority"` commit after insert.
- **Compaction (`compactLocked`)**: Merging all `CollabUpdate` rows of the current epoch into a single row using `Y.mergeUpdates()` every `COLLAB_COMPACT_EVERY` (`100`) updates or when the cluster room empties (`release`).
- **Room (`collabService.js` `rooms` Map)**: An in-memory server object `{ documentId, epoch, ydoc, ytext, rows, seq, dirty, userId, timer }` caching the active `Y.Doc` for a document. Always discarded (`discardRoom`) on persistence errors.
- **Three-Way Draft Rebase (`rebaseDraft`)**: Merging a stale local `localStorage` draft into newer server content via Quill Delta `base.diff(draft)` transformed against `base.diff(current)`.
- **Embed Index Space (`\uFFFC` / `EMBED`)**: Replacing non-string Quill inserts (like `{ image }`) with a single Unicode Object Replacement Character (`U+FFFC`) so JS string offsets match Quill and `Y.Text` index arithmetic.

## 2. Distributed Systems & Database Terminology

- **CRDT (Conflict-free Replicated Data Type)**: Data structures (here `yjs`) whose concurrent updates commute and associate mathematically, guaranteeing identical convergence without central locking (`CollabSession`, `collabService`).
- **State Vector**: A compact Yjs summary `{ clientID -> clock }` exchanged in `yjs-sync` so each side sends *only* missing operations.
- **Tombstone**: Metadata retained inside a CRDT for deleted characters so concurrent edits relative to those positions still resolve deterministically.
- **Write Concern `w: "majority"` & `journal: true`**: MongoDB setting (`db.js`) requiring a write to be persisted to the on-disk journal on a majority of replica-set voting members before returning success.
- **Read Concern `"majority"`**: MongoDB setting ensuring reads only see data majority-committed, preventing uncommitted reads from a soon-to-be-deposed primary.
- **Split-Brain**: Two backend instances both believing they own exclusive write rights to the same document simultaneously; prevented in ODE by `collabFence` + unique `{documentId, epoch, seq}`.
- **Redis Sentinel**: Quorum-based high-availability monitor (`deploy/ha/sentinel.sh`) that detects Redis primary failures and promotes a replica (`mymaster`).
- **Fail Closed**: Refusing requests explicitly (`503` / error ack) when a security check or coordination dependency (Redis/Mongo) is down, rather than degrading unsafely.

## 3. Security, Web & Browser Terminology

- **HttpOnly Cookie**: A cookie (`__Secure-ode_rt`) unreadable by `document.cookie` JavaScript, protecting the refresh secret from XSS exfiltration (`sessions.js`).
- **Refresh Token Rotation & Theft Detection**: Issuing a brand-new refresh secret on every `/auth/refresh` and storing `prevHash`. Replaying an already-rotated secret outside `REFRESH_GRACE_MS` (`10s`) triggers immediate session deletion (`sessions.js:59-61`).
- **CSRF (`X-ODE-CSRF: 1`)**: Custom header checked on `/auth/refresh` and `/auth/logout` forcing a CORS preflight that cross-origin HTML forms cannot forge (`sessions.js:72-77`).
- **CSP (Content Security Policy)**: HTTP header generated at frontend build time (`gen-csp.js`) and injected into PDF HTML (`pdfService.js`), restricting script, style, image, and network origins.
- **SSRF (Server-Side Request Forgery)**: An attack where untrusted document HTML tricks a server-side renderer into fetching internal endpoints; blocked in ODE by rewriting `http(s)` image URLs, disabling JS, intercepting requests, proxy blackholing, `unshare -n`, and `internal: true` Docker networks.
- **CSS Custom Highlight API (`CSS.highlights`)**: Browser API used by `rangeHighlight.js` to highlight Find & Replace matches and clicked comment spans without mutating DOM nodes or Quill state.

## 4. React & Node.js Terminology

- **`React.memo`**: Higher-order component wrapping `EditorToolbar.js` so React skips re-rendering Quill's externally mutated toolbar DOM.
- **`AsyncLocalStorage` (`node:async_hooks`)**: Node.js async context propagation used by `lockContext.js` to carry the active `{ fence, enforced }` token implicitly through `await` boundaries.
- **Token Bucket (`TokenBucket`)**: Rate-limiting algorithm (`utils/tokenBucket.js`) allowing short bursts up to `capacity` while bounding sustained rate to `refillPerSec`.
- **FNV-1a Hash**: Fast non-cryptographic 32-bit hash used in `drafts.js` (`hashContent`) to fingerprint canonicalized Quill Deltas.

---

## Cross-References
- Previous: [Chapter 15 — Architecture Decision Records (ADRs)](docs/engineering-handbook/15-architecture-decisions.md)
- Next: [Chapter 17 — Progressive Learning Roadmap](docs/engineering-handbook/17-learning-roadmap.md)

---

# Chapter 17 — Progressive Learning Roadmap

Follow this 7-level roadmap to move from high-level familiarity to full architectural mastery of **Docs / Online Document Editor (ODE)**.

---

## Level 1 — Understand the Application (Product & User Flows)
- **Goal**: Operate the app locally and map every UI feature to its user workflow.
- **Read**: [Chapter 00](docs/engineering-handbook/00-project-overview.md), [Chapter 01](docs/engineering-handbook/01-requirements-and-features.md), `README.md`.
- **Practice**: Boot the app with `backend/test/e2e-server.js`, sign in as Ada/Grace, edit a doc, add comments, create checkpoints, compare diffs, restore a version, and export PDF/DOCX/MD.

## Level 2 — Understand the Technologies
- **Goal**: Explain why React 18, Quill 2, Yjs, Socket.IO, Express 5, Mongoose 9, Redis, and isolated Chromium were chosen over alternatives.
- **Read**: [Chapter 02](docs/engineering-handbook/02-technology-stack.md), [Chapter 03](docs/engineering-handbook/03-technology-decisions.md).
- **Checkpoint**: Explain why `Y.Text` + Quill 2 shrinks the binding (`yQuill.js`) to 53 lines, and why Redis leases alone cannot prevent split-brain writes.

## Level 3 — Understand the System Architecture
- **Goal**: Trace container boundaries, startup/shutdown lifecycles, middleware pipelines, and module boundaries.
- **Read**: [Chapter 04](docs/engineering-handbook/04-system-architecture.md), [Chapter 05](docs/engineering-handbook/05-folder-structure.md), Diagrams 01–05.
- **Inspect**: `backend/src/server.js`, `docker-compose.yml`, `deploy/nginx-lb.conf`, `frontend/src/App.js`.

## Level 4 — Understand Internal Implementation & Algorithms
- **Goal**: Trace every line of `CollabSession`, `yQuill`, `collabService`, `coordination`, `fencing`, `sessions`, `commentAnchor`, and `drafts`.
- **Read**: [Chapter 06](docs/engineering-handbook/06-frontend-internals.md), [Chapter 07](docs/engineering-handbook/07-core-algorithms.md), [Chapter 08](docs/engineering-handbook/08-data-flow.md), [Chapter 09](docs/engineering-handbook/09-state-management.md), [Chapter 10](docs/engineering-handbook/10-performance.md).
- **Exercise**: Trace a single keystroke from `Quill` → `yQuill` → `CollabSession` → `collaborationSocket` → `collabService` → `fencing` → `MongoDB` → `@socket.io/redis-adapter` → peer `Quill`.

## Level 5 — Debug & Modify Confidently
- **Goal**: Diagnose `/ready` 503s, `FENCE_LOST`, GSI sign-in issues, and test failures without assistance; implement small changes safely.
- **Read**: [Chapter 11](docs/engineering-handbook/11-testing-and-quality.md), [Chapter 13](docs/engineering-handbook/13-developer-operations.md), [Chapter 14](docs/engineering-handbook/14-feature-modification-guide.md).
- **Exercise**: Complete Recipe 8 (add `.txt` export using existing `deltaToPlainText`) and write a unit test in `backend/test/converters.test.js`.

## Level 6 — Design & Extend Independently
- **Goal**: Architect major extensions (e.g., S3 image uploads, Team/Workspace RBAC, Web Worker diffing, or Vite migration) while preserving durability, fencing, and CSP invariants.
- **Read**: [Chapter 15](docs/engineering-handbook/15-architecture-decisions.md), `FINAL_PRODUCT_AUDIT.md`, `RUNBOOKS.md`.

## Level 7 — Explain Everything in Technical Interviews
- **Goal**: Deliver crisp 30-second, 2-minute, and 5-minute architecture explanations and handle deep-dive systems/frontend/security follow-ups.
- **Study**: [Chapter 12 — Complete Engineering Interview Preparation](docs/engineering-handbook/12-interview-preparation.md) (all 160 Q&As across Categories A–T).

---

## Cross-References
- Previous: [Chapter 16 — Glossary](docs/engineering-handbook/16-glossary.md)
- Handbook Home: [README.md](docs/engineering-handbook/README.md)

---

# Appendix A — Complete Source File Index

# Complete Source File Index

Every verified application, configuration, deployment, and test file across the repository.

## 1. Backend (`backend/`)
- `backend/src/server.js`: Express app (`createApp`), HTTP+Socket.IO wiring (`createHttpServer`), Redis/Mongo startup (`startServer`), graceful `shutdown`.
- `backend/src/config/db.js`: MongoDB connection with `w:"majority"`, `journal:true`, `readConcernLevel:"majority"`.
- `backend/src/config/origins.js`: Parses `CLIENT_ORIGIN` / `SOCKET_URL` into allowed CORS origins array.
- `backend/src/config/production.js`: Fail-closed `NODE_ENV=production` config validator (`productionProblems`).
- `backend/src/middleware/auth.js`: `verifyToken` (HS256), `sessionState` (User + Session + tokenVersion check), `requireAuth`.
- `backend/src/middleware/documentAccess.js`: `withDocumentAccess(need)` — light projection auth first, `collab.flush`, full doc reload, `404` stealth.
- `backend/src/models/*.js`: `User`, `Session`, `AuthNonce`, `Document`, `CollabUpdate`, `Comment`, `Version`.
- `backend/src/routes/authRoutes.js`: `POST /nonce`, `POST /google`, `POST /refresh`, `POST /logout`.
- `backend/src/routes/documentRoutes.js`: `GET /`, `POST /`, `GET /:id`, `POST /:id/duplicate`, `PUT /:id/star`, `PUT/PATCH /:id`, `DELETE /:id`.
- `backend/src/routes/shareRoutes.js`: `GET/POST /:id/share`, `PATCH/DELETE /:id/share/:userId`, `POST /:id/transfer-ownership`.
- `backend/src/routes/versionRoutes.js`: `GET /:id/versions`, `GET /:id/versions/:n`, `GET /:id/versions/:n/compare`, `POST /:id/versions`, `POST /:id/versions/:n/restore`.
- `backend/src/routes/commentRoutes.js`: `POST /`, `GET /:documentId`, `POST /:id/reply`, `PATCH /:id/resolve`, `DELETE /:id`.
- `backend/src/routes/exportRoutes.js`: `GET /:id/pdf`, `GET /:id/docx`, `GET /:id/markdown`.
- `backend/src/services/access.js`: `getDocumentAccess`, `canEdit`, `canComment`.
- `backend/src/services/collabService.js`: `rooms`, `loadRoom`, `catchUp`, `materialize`, `compactLocked`, `sync`, `applyClientUpdate`, `flush*`, `startEpochLocked`, `release`, `drop`, `resolveComments`, `anchorFor`.
- `backend/src/services/coordination.js`: `withLock`, `init`, `ping`, `drain`, `shutdown`, `resolveConfig`, `safePublisher`, `supervise`.
- `backend/src/services/fencing.js`: `acquire`, `holder`, `fenceFilter`, `assertHolder`, `guardedUpdate`, `FenceLostError`.
- `backend/src/services/lockContext.js`: `AsyncLocalStorage` lock context (`run`, `current`, `setEnforcing`, `isEnforcing`).
- `backend/src/services/sessions.js`: `create`, `rotate`, `endAll`, `issueAccess`, `readCookie`, `clearCookie`, `csrfOk`.
- `backend/src/services/ownership.js`: Atomic aggregation-pipeline `transferOwnership`.
- `backend/src/services/versionService.js`: `createVersion`, `autoSnapshot`, `latestVersion`, `minInterval`.
- `backend/src/services/diffService.js`: `diffDeltas`, `DiffTooLargeError`.
- `backend/src/services/deltaConverters.js`: `toLines`, `deltaToHtml`, `deltaToMarkdown`, `deltaToPlainText`, `safeFilename`, `escapeHtml`.
- `backend/src/services/textStats.js`: `plainText`, `isBlank`, `stats`, `snippetOf`, `sameContent`, `EMBED`.
- `backend/src/services/pdfService.js`: `buildHtml`, `renderRemote`, `renderDocument`.
- `backend/src/services/pdfRenderCore.js`: `renderHtml`, `isolationMode`, concurrency semaphore, Chromium launch flags, `unshare -n` wrapper.
- `backend/src/services/documentStore.js`: `snapshotStored` test/tooling helper.
- `backend/src/services/presenceService.js`: Legacy in-memory presence module.
- `backend/src/sockets/collaborationSocket.js`: Socket.IO server, per-IP connect limiter, JWT handshake auth, per-socket TokenBuckets, room lifecycle, Yjs sync/update, cursors/typing, cluster `serverSideEmitWithAck`, 30 s revalidate sweep.
- `backend/src/utils/*.js`: `clientAddress.js`, `logger.js`, `metrics.js`, `tokenBucket.js`.
- `backend/scripts/migrate-version-index.js`: Unique `(documentId, versionNumber)` migration & rollback CLI.

## 2. Renderer (`renderer/`)
- `renderer/server.js`: Standalone HTTP `/health` & `/render` bearer-authenticated PDF server delegating to `pdfRenderCore.js`.

## 3. Frontend (`frontend/src/`)
- `index.js`, `App.js`: Root mount, `AuthProvider`, `ToastProvider`, `Router`, `PrivateRoute`, `NewDocument`, `EditorRoute`.
- `AuthContext.js`: In-memory access JWT lifecycle, `navigator.locks` refresh, legacy migration, `signOut`.
- `LoginPage.js`: `useGoogleButton` async nonce + GIS render, blocked/failed/unconfigured notices.
- `DocumentsDashboard.js`, `hooks/useDocuments.js`: Library filter/search/sort/view, star/duplicate/delete.
- `ShareModal.js`: Invite form, role dropdown, ownership transfer confirm.
- `TextEditor.js`: Master editor orchestrating Quill 2, `CollabSession`, Socket.IO, draft recovery, comments, history, layout, export.
- `lib/api.js`: `api()`, `downloadFile()`, `liveToken` memory store, transparent 401 refresh retry.
- `lib/collabSession.js`: `CollabSession` class (30 ms outbox, state-vector sync, backoff retries, generation counter, anti-entropy timer).
- `lib/yQuill.js`: `bindQuill`, `contentOf`, `applyRemote`.
- `lib/commentAnchor.js`: `makeAnchor`, `resolveAnchor`, `withLivePositions`.
- `lib/drafts.js`: `saveDraft`, `loadDraft`, `clearDraft`, `pruneDrafts`, `hashContent`, `classifyDraft`, `rebaseDraft`.
- `lib/rangeHighlight.js`: `indexedText`, `findMatches`, `setHighlight`, `clearHighlight`, `scrollToIndex`, `inlineFormatAt`.
- `lib/format.js`, `lib/textOf.js`: `timeAgo`, `countWords`, `plainTextOf`.
- `components/*.js`: `AppSidebar`, `EditorStatus`, `EditorToolbar`, `FindReplaceBar`, `HistoryPanel`, `RecoveryDialog`, `SidePanel`, `VersionViewer`.
- `components/ui/*.js`: `Avatar`, `Dialog`/`ConfirmDialog`, `Menu`/`MenuItem`, `ToastProvider`/`useToast`.
- `scripts/gen-csp.js`: Build-time Nginx CSP generator.

---

# Appendix B — Feature-to-Code Lookup Map

# Feature-to-Code Quick Lookup Map

| Feature / Concern | Frontend File(s) | Backend File(s) | Tests |
|---|---|---|---|
| Google OAuth Sign-In | `LoginPage.js`, `AuthContext.js` | `routes/authRoutes.js`, `models/AuthNonce.js`, `models/User.js` | `integration/googleAuth.test.js` |
| Rotating Cookie Sessions | `AuthContext.js`, `lib/api.js` | `services/sessions.js`, `models/Session.js`, `middleware/auth.js` | `frontend/__tests__/auth.test.js`, `integration/sessions.test.js` |
| Dashboard Library | `DocumentsDashboard.js`, `hooks/useDocuments.js`, `components/AppSidebar.js` | `routes/documentRoutes.js` | `backend/test/dashboard.test.js`, `integration/listFlush.test.js` |
| Live Co-Editing (Yjs) | `TextEditor.js`, `lib/collabSession.js`, `lib/yQuill.js` | `sockets/collaborationSocket.js`, `services/collabService.js`, `models/CollabUpdate.js` | `frontend/__tests__/collab.test.js`, `backend/test/collab.test.js`, `integration/cluster.test.js` |
| Distributed Locks & Fencing | — | `services/coordination.js`, `services/fencing.js`, `services/lockContext.js` | `integration/coordination.test.js`, `integration/fencing.test.js` |
| Presence & Live Cursors | `TextEditor.js` (`quill-cursors`) | `sockets/collaborationSocket.js` | `qa/browser-smoke.js`, `qa/browser-smoke-cluster.js` |
| Sharing & Ownership Transfer | `ShareModal.js` | `routes/shareRoutes.js`, `services/ownership.js`, `services/access.js` | `frontend/__tests__/share.test.js`, `backend/test/roles.test.js`, `integration/ownershipTransfer.test.js` |
| Anchored Threaded Comments | `components/SidePanel.js`, `lib/commentAnchor.js`, `TextEditor.js` | `routes/commentRoutes.js`, `models/Comment.js`, `services/collabService.js` | `frontend/__tests__/anchor.test.js`, `commentThreads.test.js`, `backend/test/anchors.test.js`, `commentsWorkflow.test.js` |
| Version History, Diff & Restore | `components/HistoryPanel.js`, `components/VersionViewer.js` | `routes/versionRoutes.js`, `services/versionService.js`, `services/diffService.js`, `models/Version.js` | `backend/test/versions.test.js`, `integration/versionIndex.test.js` |
| Offline Draft Recovery | `lib/drafts.js`, `components/RecoveryDialog.js`, `TextEditor.js` | — | `frontend/__tests__/drafts.test.js`, `collab.test.js`, `qa/browser-smoke-phase2.js` |
| Find & Replace | `components/FindReplaceBar.js`, `lib/rangeHighlight.js` | — | `frontend/__tests__/ui.test.js`, `qa/browser-smoke-phase2.js` |
| PDF / DOCX / MD Export | `TextEditor.js`, `lib/api.js` (`downloadFile`) | `routes/exportRoutes.js`, `services/deltaConverters.js`, `services/pdfService.js`, `services/pdfRenderCore.js`, `renderer/server.js` | `backend/test/converters.test.js`, `pdfExport.test.js`, `rendererService.test.js` |
| Observability & Health | — | `server.js` (`/health`, `/ready`, `/metrics`), `utils/logger.js`, `utils/metrics.js` | `backend/test/observability.test.js`, `integration/observability.test.js` |

---

# Appendix C — Developer Command Reference

# Command Reference

## Local Development
```bash
# Backend API & Socket.IO on :3000
cd backend && npm install && npm start

# Backend with nodemon auto-reload
cd backend && npm run dev

# Frontend SPA on :3001
cd frontend && npm install && PORT=3001 npm start

# Local E2E Harness (no MongoDB or Google OAuth needed)
cd frontend && npm run build
cd ../backend && node test/e2e-server.js
```

## Testing & Build Validation
```bash
# Backend unit tests (in-memory fakeModels)
cd backend && npm test

# Single backend test file
cd backend && node --test test/converters.test.js

# Backend real MongoDB + Redis integration tests
cd backend && MONGOD_BIN=/path/to/mongod npm run test:integration

# Frontend unit tests
cd frontend && CI=true npx react-scripts test --watchAll=false

# Frontend production build (ESLint warnings fail in CI mode)
cd frontend && CI=true npm run build
```

## Database Migration
```bash
cd backend
node scripts/migrate-version-index.js
node scripts/migrate-version-index.js --apply
node scripts/migrate-version-index.js --apply --renumber
node scripts/migrate-version-index.js --rollback
```

## Docker Compose & High Availability
```bash
# Standard stack (:8080 web, :8081 api)
docker compose up -d --build --wait

# HA stack (3-member Mongo rs0 + 3 Redis + 3 Sentinels)
openssl rand -base64 756 > deploy/ha/mongo-keyfile && chmod 400 deploy/ha/mongo-keyfile
docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d

# Graceful rolling stop
docker compose stop backend1
```

## Load & Chaos Benchmarks (`backend/load/`)
```bash
cd backend
node load/loadtest.js --users 10 --docs 2 --rate 2 --duration 60 --rest 4 --out /tmp/load.json
node load/failures.js --only 1,3 --users 12 --docs 4 --rate 2 --out /tmp/failures.json
```

---

# Appendix D — Complete Mermaid Diagram Collection

# Complete Mermaid Diagram Source Collection

All architectural, sequence, data-flow, state, testing, and debugging diagrams for **Docs / Online Document Editor (ODE)**.

## Diagram 1: High-Level System & Deployment Architecture

- Source: [`diagrams/mermaid/01-system-architecture.mmd`](docs/engineering-handbook/diagrams/mermaid/01-system-architecture.mmd)
- Rendered PNG: [`diagrams/rendered/01-system-architecture.png`](docs/engineering-handbook/diagrams/rendered/01-system-architecture.png)

```mermaid
flowchart LR
    Browser["Browser Client\n(React 18 + Quill 2 + Yjs)"]
    LB["Nginx Load Balancer\n(:8080 Web, :8081 API/WS)"]
    FE["Frontend Container\n(Nginx Static SPA + CSP)"]
    BE1["Backend Instance 1\n(Express 5 + Socket.IO)"]
    BE2["Backend Instance 2\n(Express 5 + Socket.IO)"]
    Redis["Redis / Sentinel HA\n(Pub/Sub Adapter + Leases)"]
    Mongo["MongoDB 7.0 / rs0\n(w:majority + readConcern:majority)"]
    RP["Render Proxy\n(Nginx :3100)"]
    Renderer["Isolated PDF Renderer\n(Chromium, internal net, no egress)"]

    Browser -->|HTTP :8080| LB
    Browser -->|REST & WSS :8081| LB
    LB --> FE
    LB --> BE1
    LB --> BE2
    BE1 <-->|Pub/Sub + SET NX PX| Redis
    BE2 <-->|Pub/Sub + SET NX PX| Redis
    BE1 <-->|Mongoose + Fencing| Mongo
    BE2 <-->|Mongoose + Fencing| Mongo
    BE1 -->|POST /render + Bearer| RP
    BE2 -->|POST /render + Bearer| RP
    RP -->|proxy_pass :3100| Renderer
```

---

## Diagram 2: Technology Stack & Library Interaction Map

- Source: [`diagrams/mermaid/02-tech-stack-architecture.mmd`](docs/engineering-handbook/diagrams/mermaid/02-tech-stack-architecture.mmd)
- Rendered PNG: [`diagrams/rendered/02-tech-stack-architecture.png`](docs/engineering-handbook/diagrams/rendered/02-tech-stack-architecture.png)

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 18.3 + CRA 5)"]
      RRouter["react-router-dom 7.0"]
      Quill["Quill 2.0.3 + quill-cursors 4.1"]
      YjsC["yjs 13.6.33 (CRDT)"]
      SIOClient["socket.io-client 4.8.1"]
      DraftLS["localStorage Drafts + FNV-1a Hash"]
    end
    subgraph Server["Backend API & Socket Tier (Node 22 + Express 5.2)"]
      Exp["express 5.2 + helmet 8.3 + cors + rate-limit"]
      AuthLib["google-auth-library 10.6 + jsonwebtoken 9.0"]
      SIOServer["socket.io 4.8.3 + @socket.io/redis-adapter 8.3"]
      YjsS["yjs 13.6.29 (Server Room Y.Doc)"]
      ExportLibs["docx 9.6.1 + diff 8.0.4 + deltaConverters"]
    end
    subgraph DataInfra["Coordination, Persistence & Rendering"]
      Mongoose["mongoose 9.3 -> MongoDB 7.0"]
      RedisClients["redis 5.11 / ioredis 5.10 -> Redis 7.2"]
      RendererSvc["ode-renderer (puppeteer-core 25.16 + Chromium)"]
    end
    Quill <-->|yQuill bindQuill| YjsC
    YjsC <-->|yjs-update / yjs-sync| SIOClient
    SIOClient <-->|WebSocket| SIOServer
    SIOServer <--> YjsS
    YjsS --> Mongoose
    Exp --> AuthLib
    Exp --> ExportLibs
    ExportLibs -->|HTML| RendererSvc
    SIOServer <--> RedisClients
```

---

## Diagram 3: Frontend React Component Hierarchy

- Source: [`diagrams/mermaid/03-frontend-component-hierarchy.mmd`](docs/engineering-handbook/diagrams/mermaid/03-frontend-component-hierarchy.mmd)
- Rendered PNG: [`diagrams/rendered/03-frontend-component-hierarchy.png`](docs/engineering-handbook/diagrams/rendered/03-frontend-component-hierarchy.png)

```mermaid
flowchart TD
    Index["index.js (createRoot)"] --> App["App.js (AuthProvider + ToastProvider + Router)"]
    App --> Login["LoginPage.js (/login)\nuseGoogleButton + GIS"]
    App --> Priv["PrivateRoute"]
    Priv --> Dash["DocumentsDashboard.js (/)\nuseDocuments + filter/sort/grid"]
    Priv --> NewDoc["NewDocument (/documents/new)"]
    Priv --> Editor["TextEditor.js (/documents/:id)"]
    Dash --> Sidebar1["AppSidebar (variant=library)"]
    Dash --> ConfirmDel["ConfirmDialog (ui/Dialog.js)"]
    Editor --> Sidebar2["AppSidebar (variant=documents)"]
    Editor --> Status["EditorStatus.js"]
    Editor --> Toolbar["EditorToolbar.js (React.memo)"]
    Editor --> FindBar["FindReplaceBar.js"]
    Editor --> SidePanel["SidePanel.js (Outline | Comments | History)"]
    SidePanel --> HistPanel["HistoryPanel.js"]
    Editor --> RecDlg["RecoveryDialog.js"]
    Editor --> VerViewer["VersionViewer.js (Preview | Diff | Restore)"]
    Editor --> ShareMod["ShareModal.js"]
```

---

## Diagram 4: Backend Module Dependency Architecture

- Source: [`diagrams/mermaid/04-module-dependency-map.mmd`](docs/engineering-handbook/diagrams/mermaid/04-module-dependency-map.mmd)
- Rendered PNG: [`diagrams/rendered/04-module-dependency-map.png`](docs/engineering-handbook/diagrams/rendered/04-module-dependency-map.png)

```mermaid
flowchart LR
    Entry["server.js\n(createApp, startServer, shutdown)"]
    Config["config/db.js, origins.js, production.js"]
    MW["middleware/auth.js, documentAccess.js"]
    Routes["routes/: auth, document, share, version, comment, export"]
    Socket["sockets/collaborationSocket.js"]
    Collab["services/collabService.js"]
    Coord["services/coordination.js + lockContext.js + fencing.js"]
    Versions["services/versionService.js + diffService.js + ownership.js"]
    Export["services/pdfService.js + pdfRenderCore.js + deltaConverters.js"]
    Sessions["services/sessions.js + access.js + textStats.js"]
    Models["models/: User, Session, AuthNonce, Document, CollabUpdate, Version, Comment"]
    Utils["utils/: logger, metrics, tokenBucket, clientAddress"]

    Entry --> Config
    Entry --> Routes
    Entry --> Socket
    Entry --> Coord
    Routes --> MW
    Routes --> Collab
    Routes --> Versions
    Routes --> Export
    Routes --> Sessions
    Socket --> MW
    Socket --> Collab
    Socket --> Utils
    Collab --> Coord
    Collab --> Versions
    Collab --> Models
    Coord --> Models
    MW --> Sessions
    MW --> Models
```

---

## Diagram 5: Application Initialization & Authentication Sequence

- Source: [`diagrams/mermaid/05-app-initialization-sequence.mmd`](docs/engineering-handbook/diagrams/mermaid/05-app-initialization-sequence.mmd)
- Rendered PNG: [`diagrams/rendered/05-app-initialization-sequence.png`](docs/engineering-handbook/diagrams/rendered/05-app-initialization-sequence.png)

```mermaid
sequenceDiagram
    participant Boot as server.js
    participant DB as MongoDB
    participant Coord as coordination.js
    participant Client as AuthContext / LoginPage
    participant Google as Google GSI

    Boot->>DB: connectDB() w:majority, journal:true
    Boot->>Coord: coordination.init() (Standalone or Sentinel)
    Boot->>DB: Check Version unique index (documentId, versionNumber)
    Boot->>Boot: createHttpServer() + server.listen(PORT)
    Note over Client,Google: Browser Cold Start
    Client->>Boot: POST /auth/refresh (credentials:include, X-ODE-CSRF:1)
    Boot-->>Client: 401 No session (or 200 rotated token)
    Client->>Boot: POST /auth/nonce
    Boot->>DB: AuthNonce.create(_id=sha256(nonce))
    Boot-->>Client: { nonce }
    Client->>Google: google.accounts.id.initialize({ client_id, nonce })
    Google-->>Client: ID Token (credential)
    Client->>Boot: POST /auth/google { idToken }
    Boot->>DB: AuthNonce.findOneAndDelete + User upsert + Session.create
    Boot-->>Client: Set-Cookie __Secure-ode_rt + { token (15m), user }
```

---

## Diagram 6: Live Collaborative Edit & Yjs Persistence Pipeline

- Source: [`diagrams/mermaid/06-realtime-collab-pipeline.mmd`](docs/engineering-handbook/diagrams/mermaid/06-realtime-collab-pipeline.mmd)
- Rendered PNG: [`diagrams/rendered/06-realtime-collab-pipeline.png`](docs/engineering-handbook/diagrams/rendered/06-realtime-collab-pipeline.png)

```mermaid
sequenceDiagram
    participant Q as Quill 2 Editor
    participant YQ as yQuill + CollabSession
    participant WS as collaborationSocket.js
    participant CS as collabService.js
    participant LK as coordination + fencing
    participant DB as MongoDB

    Q->>YQ: text-change (source: user)
    YQ->>YQ: ytext.applyDelta(ops, BINDING)
    YQ->>YQ: outbox.push(update) -> 30ms batchTimer
    YQ->>WS: emit("yjs-update", { documentId, epoch, update })
    WS->>WS: TokenBucket.take() + getDocumentAccess() + canEdit()
    WS->>CS: applyClientUpdate(docId, epoch, bytes, userId)
    CS->>LK: withLock -> Redis SET NX PX -> fencing.acquire ($inc collabFence)
    CS->>CS: loadRoom() (seed seq=1 if empty) + Y.applyUpdate(room.ydoc, bytes)
    alt Duplicate / no-op update
      CS->>LK: assertHolder(seq, ack-duplicate, w:majority)
      CS-->>WS: { ok: true, relay: false, duplicate: true }
    else New state changes
      CS->>LK: assertHolder(seq, append-claim, w:1)
      CS->>DB: CollabUpdate.create({ documentId, epoch, seq, update })
      CS->>LK: assertHolder(seq, append-commit, w:majority)
      CS->>CS: scheduleMaterialize (1000ms) + compactLocked if rows >= 100
      CS-->>WS: { ok: true, relay: true }
      WS-->>YQ: ack({ ok: true }) & socket.to(docId).emit("yjs-update")
    end
```

---

## Diagram 7: Distributed Lock & Two-Layer MongoDB Fencing Flow

- Source: [`diagrams/mermaid/07-fencing-and-lock-flow.mmd`](docs/engineering-handbook/diagrams/mermaid/07-fencing-and-lock-flow.mmd)
- Rendered PNG: [`diagrams/rendered/07-fencing-and-lock-flow.png`](docs/engineering-handbook/diagrams/rendered/07-fencing-and-lock-flow.png)

```mermaid
flowchart TD
    Req["Locked Operation\n(applyClientUpdate / sync / flush / restore)"]
    LocalQ["Layer 1: coordination.js\nIn-process Promise queue (local Map)"]
    RedisL["Layer 2: Redis Lease\nSET ode:lock:docId token NX PX 15000\nRenew every TTL/3; Fail closed if down"]
    FenceAcq["Layer 3a: fencing.acquire(docId)\n$inc collabFence in MongoDB (w:majority)"]
    ALS["lockContext.run(docId, { fence, enforced })\nStored in AsyncLocalStorage"]
    Claim["Layer 3b: assertHolder(append-claim, w:1)\nCheck collabFence == mine AND restoreCount == epoch"]
    Insert["CollabUpdate.create({ docId, epoch, seq, update })\nUnique partial index {documentId, epoch, seq}"]
    Commit["Layer 3c: assertHolder(append-commit, w:majority)\nProves ownership survived until AFTER insert"]
    Ok["Return { ok: true, relay: true }"]
    Lost["FENCE_LOST / E11000\ndiscardRoom() -> Return { ok: false, code: persist }\n(If keptRow in current epoch: relay:true to peers, no ack)"]

    Req --> LocalQ --> RedisL --> FenceAcq --> ALS --> Claim --> Insert --> Commit --> Ok
    Claim -->|matchedCount != 1| Lost
    Insert -->|E11000 dup seq| Lost
    Commit -->|matchedCount != 1| Lost
```

---

## Diagram 8: Offline Editing, Reconnect Sync & Draft Recovery Flow

- Source: [`diagrams/mermaid/08-offline-sync-and-recovery.mmd`](docs/engineering-handbook/diagrams/mermaid/08-offline-sync-and-recovery.mmd)
- Rendered PNG: [`diagrams/rendered/08-offline-sync-and-recovery.png`](docs/engineering-handbook/diagrams/rendered/08-offline-sync-and-recovery.png)

```mermaid
flowchart TD
    Drop["Socket Disconnects"] --> Disc["session.disconnected()\nsynced=false, needsPush=true, gen++"]
    Disc --> EditOff["User Keeps Typing Offline\nY.Doc accumulates updates + 400ms saveDraft()"]
    EditOff -->|Reconnect| Join["socket connect -> join-document"]
    Join --> Sync["yjs-sync(epoch, Y.encodeStateVector(ydoc))"]
    Sync --> Apply["applyRemote(ydoc, serverUpdate)\nPush missing = Y.encodeStateAsUpdate(ydoc, serverSV)"]
    Apply --> Idle["onIdle -> markAcked() -> clearDraft(docId)"]

    Open["Document Open (GET /documents/:id)"] --> LoadD["loadDraft(docId) from localStorage"]
    LoadD --> Class["classifyDraft(draft, serverDoc)"]
    Class -->|none or identical| Ready["clearDraft -> Enable Editor"]
    Class -->|epoch match & hash match| RecDlg["RecoveryDialog (recover)"]
    Class -->|server changed / restored| StaleDlg["RecoveryDialog (stale)"]
    StaleDlg -->|has baseContent| Rebase["rebaseDraft(Delta, base, draft, current)\n3-way OT transform"]
    RecDlg -->|Recover| ApplyDiff["current.diff(draft) -> q.updateContents(change, user)"]
```

---

## Diagram 9: Durable Comment Anchor & Epoch Re-Anchoring Lifecycle

- Source: [`diagrams/mermaid/09-comment-anchor-lifecycle.mmd`](docs/engineering-handbook/diagrams/mermaid/09-comment-anchor-lifecycle.mmd)
- Rendered PNG: [`diagrams/rendered/09-comment-anchor-lifecycle.png`](docs/engineering-handbook/diagrams/rendered/09-comment-anchor-lifecycle.png)

```mermaid
flowchart TD
    Select["User Selects Text [index, length]"] --> Make["makeAnchor(ytext, epoch, index, length)\nstart=RelPos(index, assoc=0), end=RelPos(index+len, assoc=-1)"]
    Make --> Post["POST /comments { position, anchor, quote }"]
    Post --> Validate{"validRelative(start/end)\nand sent.epoch == currentEpoch?"}
    Validate -->|No| Err409["400 Invalid / 409 Restored"]
    Validate -->|Yes| SaveC["Comment.create() + emit comments-changed"]
    SaveC --> GetC["GET /comments/:documentId -> collab.resolveComments()"]
    GetC --> EpochChk{"anchor.epoch == room.epoch?"}
    EpochChk -->|Same Epoch| Live["createAbsolutePositionFromRelativePosition()\nFollows concurrent inserts/deletes"]
    Live -->|e > s| Active["position: {index: s, length: e-s}, orphaned: false"]
    Live -->|e <= s or null| Orphan["position: null, orphaned: true (quote preserved)"]
    EpochChk -->|After Restore (New Epoch)| QuoteSearch["findQuote(indexText, c.quote, hint)"]
    QuoteSearch -->|Found| ReAnchor["anchorForRange() -> upgrade Comment anchor"]
    QuoteSearch -->|Not Found| Orphan
```

---

## Diagram 10: Version Restore & Collaboration Epoch Transition Sequence

- Source: [`diagrams/mermaid/10-version-restore-epoch-flow.mmd`](docs/engineering-handbook/diagrams/mermaid/10-version-restore-epoch-flow.mmd)
- Rendered PNG: [`diagrams/rendered/10-version-restore-epoch-flow.png`](docs/engineering-handbook/diagrams/rendered/10-version-restore-epoch-flow.png)

```mermaid
sequenceDiagram
    participant UI as VersionViewer.js
    participant Route as versionRoutes.js
    participant Lock as withLock + fencing
    participant Collab as collabService.js
    participant DB as MongoDB
    participant Peers as All Connected Clients

    UI->>Route: POST /documents/:id/versions/:n/restore
    Route->>Lock: withLock(docId)
    Lock->>Collab: flushLocked(docId) (materialize pending updates)
    Lock->>Lock: assertHolder(epoch, restore-claim)
    Lock->>DB: autoSnapshot(pre-restore)
    Lock->>DB: fencing.guardedUpdate($inc restoreCount, content)
    Note over DB: Atomic commit point: epoch changes N -> N+1
    Lock->>DB: createVersion(kind: "restore", restoredFrom: n)
    Lock->>Collab: startEpochLocked(docId, newEpoch)
    Collab->>DB: CollabUpdate.deleteMany({ epoch < newEpoch })
    Route-->>Peers: io.to(docId).emit("document-restored", { restoreCount })
    Peers->>Peers: handleEpochChange() -> stash unsaved draft -> session.reset(newEpoch)
    Peers->>Route: Re-sync on fresh Y.Doc in new epoch
```

---

## Diagram 11: CollabSession Client State Machine

- Source: [`diagrams/mermaid/11-state-machine.mmd`](docs/engineering-handbook/diagrams/mermaid/11-state-machine.mmd)
- Rendered PNG: [`diagrams/rendered/11-state-machine.png`](docs/engineering-handbook/diagrams/rendered/11-state-machine.png)

```mermaid
stateDiagram-v2
    [*] --> Joining : socket.connect -> start()
    Joining --> Syncing : join-document ok (role, epoch)
    Joining --> ErrorRetry : timeout / network error
    Syncing --> Saved : yjs-sync ok & no local delta
    Syncing --> Saving : yjs-sync ok & missing.length > 2
    Syncing --> BlockedStale : code == stale (epoch mismatch)
    Syncing --> BlockedRevoked : code == forbidden (onRevoked)
    Saved --> Dirty : local edit -> outbox (30ms batch)
    Dirty --> Saving : _flushOutbox() -> emit yjs-update
    Saving --> Saved : ack ok & idle
    Saving --> BlockedRevoked : code == forbidden (onForbidden)
    Saving --> ErrorRetry : timeout / persist / rate error
    ErrorRetry --> Syncing : backoff timer (2s, 5s, 10s, 30s) -> sync()
    Saved --> OfflineIdle : socket disconnect (conn=offline)
    Dirty --> OfflineDirty : socket disconnect (needsPush=true)
    Saving --> OfflineDirty : socket disconnect (needsPush=true)
    OfflineIdle --> Joining : socket reconnect -> start()
    OfflineDirty --> Joining : socket reconnect -> start()
    BlockedStale --> Joining : handleEpochChange() -> reset(newEpoch)
```

---

## Diagram 12: Phase 6 HttpOnly Refresh Rotation & Theft Detection Flow

- Source: [`diagrams/mermaid/12-session-security-flow.mmd`](docs/engineering-handbook/diagrams/mermaid/12-session-security-flow.mmd)
- Rendered PNG: [`diagrams/rendered/12-session-security-flow.png`](docs/engineering-handbook/diagrams/rendered/12-session-security-flow.png)

```mermaid
flowchart TD
    SignIn["POST /auth/google (verified ID token + single-use nonce)"] --> CreateS["sessions.create()\n15m Access JWT (in JS memory only)\nSet-Cookie __Secure-ode_rt (Path=/auth, HttpOnly)"]
    CreateS --> ApiCall["API Call: Authorization Bearer <accessToken>"]
    ApiCall -->|401 Expired| Refresh["POST /auth/refresh\ncredentials: include + X-ODE-CSRF: 1"]
    Refresh --> CSRF{"X-ODE-CSRF==1 and\nOrigin allowed?"}
    CSRF -->|No| Deny403["403 Forbidden"]
    CSRF -->|Yes| Rotate["Atomic Session.findOneAndUpdate\nMatch _id=sid & refreshHash=sha(secret)\nSet prevHash=refreshHash, refreshHash=sha(next)"]
    Rotate -->|Matched| IssueNew["Set-Cookie new secret + new 15m Access JWT"]
    Rotate -->|Not Matched| Grace{"prevHash matched within\nREFRESH_GRACE_MS (10s)?"}
    Grace -->|Yes (Multi-Tab Race)| Retry409["409 { retry: true } -> Client sleeps 800ms & retries"]
    Grace -->|No (Token Replayed)| Theft["Session.findOneAndDelete + clearCookie\nio.endUserSessions() -> 401 Session ended"]
```

---

## Diagram 13: Testing & Quality Engineering Pyramid

- Source: [`diagrams/mermaid/13-testing-pyramid.mmd`](docs/engineering-handbook/diagrams/mermaid/13-testing-pyramid.mmd)
- Rendered PNG: [`diagrams/rendered/13-testing-pyramid.png`](docs/engineering-handbook/diagrams/rendered/13-testing-pyramid.png)

```mermaid
flowchart TB
    L4["E2E & Chaos / Load Verification\nqa/*.js (Playwright 2-instance smokes) + backend/load/failures.js (12 fault scenarios)"]
    L3["Cluster & HA Integration Tests (18 files)\nbackend/test/integration/*.test.js (Real mongod replset + 3 Redis + 3 Sentinels)"]
    L2["In-Process API & Socket Tests (13 files)\nbackend/test/*.test.js (node:test + fakeModels + real HTTP/Socket.IO/Yjs)"]
    L1["Frontend Unit & Component Tests (7 suites)\nfrontend/src/__tests__/*.test.js (Jest + React Testing Library + jsdom)"]
    CI["GitHub Actions CI (.github/workflows/ci.yml)\nBackend Unit -> Integration (skips=fail) -> Frontend Test+Build -> Docker Compose Smoke"]

    L1 --> L2 --> L3 --> L4 --> CI
```

---

## Diagram 14: Production & Development Debugging Decision Tree

- Source: [`diagrams/mermaid/14-debugging-decision-tree.mmd`](docs/engineering-handbook/diagrams/mermaid/14-debugging-decision-tree.mmd)
- Rendered PNG: [`diagrams/rendered/14-debugging-decision-tree.png`](docs/engineering-handbook/diagrams/rendered/14-debugging-decision-tree.png)

```mermaid
flowchart TD
    Start["Incident or Bug Symptom"] --> Q1{"Login button blank\nor sign-in fails?"}
    Q1 -->|Yes| A1["Check REACT_APP_GOOGLE_CLIENT_ID,\nAdBlocker/Brave Shields, Authorized Origins,\nand backend GOOGLE_NONCE / CLIENT_ORIGIN"]
    Q1 -->|No| Q2{"GET /ready returns 503?"}
    Q2 -->|mongo: down| A2["Check MONGO_URI, replset primary election,\nand majority availability (2 of 3 members)"]
    Q2 -->|redis: down| A3["Check Redis primary & Sentinel quorum;\ncheck -failover-abort-no-good-slave in Sentinel logs"]
    Q2 -->|200 ready| Q3{"Edits fail with persist /\nFENCE_LOST / LOCK_TIMEOUT?"}
    Q3 -->|Yes| A4["Check collab_fence_lost_total in /metrics,\nMongo primary health, Redis lock latency, GC pauses"]
    Q3 -->|No| Q4{"PDF export returns 503?"}
    Q4 -->|Yes| A5["Check render-proxy -> renderer /health,\nPDF_RENDERER_TOKEN, PDF_CONCURRENCY (default 2)"]
    Q4 -->|No| Q5{"Comments / History stale\nor wrong role?"}
    Q5 -->|Yes| A6["Check socket.io Redis adapter pub/sub health,\ncollab.flush(), and Document.restoreCount epoch"]
```

---

---

