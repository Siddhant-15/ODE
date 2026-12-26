# ODE — Project Mastery & Hands-On Engineering Workbook

> **Companion Practice Manual to `COMPLETE_PROJECT_ENGINEERING_HANDBOOK.md`**  
> Built strictly from the verified source code of **Docs / Online Document Editor (ODE)**.  
> Do **not** modify application source files while studying Parts 1, 2, 4, 5, 6, or 7; for Part 3 coding challenges, work on a separate branch or copy.

---

## How to Use This Workbook

1. **Attempt before peeking**: Every question in Part 1 and Part 7 has a separate Answer Key further down so you can test your recall honestly.
2. **Keep the codebase open**: Use the file paths and function names in the navigation and tracing prompts to inspect the real code in your editor.
3. **Respect all 8 Project Invariants**: Never break auth-before-flush, majority persistence before ack, `withLock` + `fencing`, epoch isolation (`restoreCount`), `\n`/`\uFFFC` alignment, RAM-only access JWTs, `EditorToolbar` memoization, or PDF renderer isolation.

---

# PART 1 — CHAPTER-BY-CHAPTER LEARNING EXERCISES

Each of the 18 handbook chapters (`00`–`17`) has **20 exercises** (5 Basic, 5 Technical, 5 Source-Code Navigation, 3 Practical Scenarios, 2 Interview-Style Questions). Answers are collected in **Part 1 Answer Keys** immediately after Chapter 17.

---

## Chapter 00 — Project Overview & Fundamentals

### Basic Questions
1. What kind of application is ODE, and which explicit product category does `README.md` say it excludes?
2. Name the four user roles supported on a document.
3. Why does a simple REST `PUT /documents/:id` auto-save fail when two users edit simultaneously?
4. Which database acts as the single durable source of truth for ODE, and what optional component enables multi-instance coordination?
5. How does a user export a finished document, and which three formats are supported?

### Technical Questions
6. Why does ODE return HTTP `404 Document not found` instead of `403 Forbidden` when an unauthorized user requests a document ID?
7. Explain the distinction between `CollabUpdate` and `Document.content` in ODE's persistence architecture.
8. Why does `qa/browser-smoke.js` assert `!(await A.page.content()).match(/✨|Rewrite|Summarize/)`?
9. When `POST /documents/:id/duplicate` runs, what is copied to the new document and what is intentionally left behind?
10. What happens to a user's live WebSocket editing session if the owner removes them as a collaborator?

### Source-Code Navigation Exercises
11. Open `backend/src/routes/documentRoutes.js` and locate the route that creates a duplicate copy. What default title suffix and `MAX_TITLE` limit does it apply?
12. Open `backend/src/middleware/documentAccess.js` and trace what line runs `collab.flush(id)`. Why does `getDocumentAccess` run *before* `collab.flush(id)`?
13. Open `backend/src/routes/commentRoutes.js` and find which roles are allowed to delete a comment thread (`DELETE /:id`).
14. Open `frontend/src/App.js` and identify the four client-side routes and the fallback route.
15. Open `backend/test/e2e-server.js` and list the three pre-seeded users and the three TCP ports it opens.

### Practical Scenarios
16. **Scenario**: A product manager asks you where to add an "Archive Organization Workspace" page. Based on `FINAL_PRODUCT_AUDIT.md` and `Document.js`, does a Workspace/Team model exist today, and what core model changes would it require?
17. **Scenario**: A user complains that starring a document caused it to jump to the top of everyone else's "Last modified" list. Check `documentRoutes.js` `PUT /:id/star` — would this actually happen in the current code? Why or why not?
18. **Scenario**: A teammate runs `node test/e2e-server.js` without running `npm run build` in `frontend/` first. What fails and why?

### Interview-Style Questions
19. Give a crisp 60-second architectural overview of ODE highlighting how it prevents lost edits during concurrent editing and backend crashes.
20. How does ODE enforce authorization consistently across both HTTP REST endpoints and real-time Socket.IO events?

---

## Chapter 01 — Requirements, Constraints & Design Principles

### Basic Questions
1. What are the minimum Node.js and MongoDB/Redis versions used by the project's CI and Dockerfiles?
2. What is the maximum allowed image size in `TextEditor.js`, and how are images stored?
3. What does "fail closed" mean in the context of Redis coordination in ODE?
4. What happens to `Version` records when a new revision is restored? Are earlier revisions deleted?
5. What happens on `GET /ready` when MongoDB or Redis is unreachable?

### Technical Questions
6. List four explicit resource caps enforced across the backend and frontend (e.g., payload sizes, diff limits, PDF queue, local drafts).
7. Why can `GET /metrics` be safely exposed internally without leaking user emails or document text, and how is it protected on the public load balancer?
8. Explain the "Memory never runs ahead of the database" principle and name the function in `collabService.js` that enforces it.
9. Why does `config/production.js` treat a missing `GOOGLE_CLIENT_ID` as a warning while treating `JWT_SECRET` < 32 chars as a fatal boot error?
10. What are the known remaining limitations documented in `FINAL_PRODUCT_AUDIT.md` §5?

### Source-Code Navigation Exercises
11. Open `backend/src/config/production.js` and list all five configuration conditions checked by `productionProblems()`.
12. Open `backend/src/server.js` and locate the exact `express.json` payload size limit and the unhandled error handler's status code behavior (`413`, `4xx`, `500`).
13. Open `backend/src/services/diffService.js` and find the exact values of `MAX_COMBINED_CHARS` and `TIMEOUT_MS`.
14. Open `frontend/src/lib/drafts.js` and find `MAX_AGE_MS`, `MAX_DRAFTS`, and `MAX_BASE_CHARS`.
15. Open `backend/src/services/pdfRenderCore.js` and locate the default values of `MAX` (`PDF_CONCURRENCY`), `QUEUE` (`PDF_QUEUE`), and `TIMEOUT_MS` (`PDF_TIMEOUT_MS`).

### Practical Scenarios
16. **Scenario**: During a network outage, only 1 of 3 MongoDB replica-set members remains reachable. A user types in the editor. Should their `yjs-update` return `{ ok: true }`? Trace what happens instead.
17. **Scenario**: An external security reviewer asks why `POST /documents/:id/share` rejects `role: "admin"` with `400` instead of defaulting it to `"editor"`. Explain the historical bug fixed in `FINAL_PRODUCT_AUDIT.md` §2 #1.
18. **Scenario**: Your team wants to raise the embedded image cap in `TextEditor.js` from `2.5 MB` to `12 MB`. Which three backend/database limits would break first?

### Interview-Style Questions
19. Why does ODE choose to fail closed when Redis is unreachable rather than falling back to in-process single-instance locking?
20. How do ODE's non-functional constraints (read-only containers, isolated renderer, majority writes) work together to minimize blast radius?

---

## Chapter 02 — Complete Technology Stack Analysis

### Basic Questions
1. Which React, Quill, Yjs, and Socket.IO versions are declared in `frontend/package.json`?
2. Which Express, Mongoose, and Yjs versions are declared in `backend/package.json`?
3. What library generates `.docx` exports in `backend/src/routes/exportRoutes.js`?
4. What library computes word-level diffs in `backend/src/services/diffService.js`?
5. What is `ode-renderer` (`renderer/package.json`), and what is its sole runtime dependency?

### Technical Questions
6. Why does `frontend/package.json` configure `"jest": { "transformIgnorePatterns": ["/node_modules/(?!(yjs|lib0)/)"] }`?
7. Explain the role of `@socket.io/redis-adapter` in a multi-instance deployment. Which two Socket.IO cluster primitives rely on it in `collaborationSocket.js`?
8. Why does `backend/Dockerfile` install dependencies with `PUPPETEER_SKIP_DOWNLOAD=1` and `--omit=optional`?
9. What role does `proxy-addr` play in `backend/src/utils/clientAddress.js`?
10. How do `quill` and `quill-cursors` interact inside `TextEditor.js`?

### Source-Code Navigation Exercises
11. Open `frontend/package.json` and inspect the `"overrides"` block. List the packages pinned there.
12. Open `backend/src/services/coordination.js` and find where `"redis"` (`createClient`) vs `"ioredis"` (`new Redis`) are required.
13. Open `backend/src/routes/exportRoutes.js` and list the classes imported from `"docx"`.
14. Open `backend/src/services/pdfService.js` and inspect line 6 (`coreMod`). Why is `pdfRenderCore` required lazily?
15. Open `frontend/src/setupTests.js` and explain why `require("crypto").webcrypto` is assigned to `globalThis.crypto`.

### Practical Scenarios
16. **Scenario**: You upgrade `yjs` on the backend to a major incompatible protocol version without upgrading `frontend/package.json`. Which Socket.IO events will start failing?
17. **Scenario**: You want to deploy on a bare-metal Linux VM *without* `PDF_RENDERER_URL`, using local Chromium. Which optional dependency in `backend/package.json` and which env var (`PUPPETEER_EXECUTABLE_PATH` / `CHROME_BIN`) come into play?
18. **Scenario**: `CI=true npm run build` fails on an unused variable warning in `frontend/`. Why did `npm start` succeed locally while CI failed?

### Interview-Style Questions
19. Explain how all libraries in ODE's keystroke path (`Quill 2` → `yjs` → `socket.io-client` → `socket.io` → `@socket.io/redis-adapter` → `mongoose`) cooperate without stepping on each other.
20. Why does the backend use `google-auth-library` server-side instead of trusting decoded email/sub claims sent directly from the React client?

---

## Chapter 03 — Technology Decisions & Comparative Trade-offs

### Basic Questions
1. What makes Quill 2 unusually simple to bind to Yjs `Y.Text` compared to ProseMirror or Slate?
2. Why does ODE use CSS Modules + CSS variables instead of a runtime CSS-in-JS library like `styled-components`?
3. Why does Socket.IO client specify `transports: ["websocket"]`?
4. What is the main downside of CRA (`react-scripts 5.0.1`) noted in Chapter 03?
5. Why does ODE still use `quill-delta` OT in `drafts.js` even though live editing uses Yjs CRDT?

### Technical Questions
6. Compare Yjs CRDT vs. centralized OT (e.g., ShareDB) for offline editing, comment anchoring, and log compaction.
7. Explain why Redis Redlock / `SET NX PX` alone is insufficient without MongoDB `collabFence`.
8. Compare in-process `puppeteer-core` vs. the isolated `ode-renderer` container vs. `pdfkit` in terms of fidelity and security blast radius.
9. Why does `coordination.js` use `ioredis` for Sentinel mode even though `node-redis` (`redis`) is used for standalone mode?
10. What trade-off does MongoDB introduce for cascading deletes (e.g. deleting a document) compared to PostgreSQL foreign keys?

### Source-Code Navigation Exercises
11. Open `frontend/src/lib/yQuill.js` and count its non-comment lines. Locate the two event listeners that bridge Quill and `Y.Text`.
12. Open `deploy/nginx-lb.conf` lines 1–14 and read the comment explaining why sticky sessions (`ip_hash`) are not needed.
13. Open `frontend/scripts/gen-csp.js` and check which directive still requires `'unsafe-inline'` and why `script-src` does not.
14. Open `backend/src/services/coordination.js` lines 194–212 and read why `supervise()` is needed for `ioredis`.
15. Open `backend/test/integration/sentinelPremise.test.js` (first 40 lines) to see what assumption about Redis Sentinel failovers it demonstrates.

### Practical Scenarios
16. **Scenario**: A corporate customer's proxy strips WebSocket `Upgrade` headers, forcing HTTP long-polling. What two changes are needed in `TextEditor.js` and `deploy/nginx-lb.conf`?
17. **Scenario**: You are asked to support nested collaborative spreadsheets/tables inside documents. Would Quill 2 or ProseMirror/TipTap be more suitable, and what part of `yQuill.js` would become vastly more complex?
18. **Scenario**: An engineer proposes replacing MongoDB with PostgreSQL. Identify three schema features in `backend/src/models/` that currently rely on MongoDB-specific capabilities.

### Interview-Style Questions
19. Defend the hybrid choice of Yjs CRDT for live collaboration + Quill Delta OT for offline draft rebasing.
20. Defend the decision to move Chromium out of the backend Docker image into `ode-renderer`.

---

## Chapter 04 — Complete System Architecture

### Basic Questions
1. Which two ports does Nginx `lb` publish in `docker-compose.yml`, and what does each serve?
2. What does `GET /health` return vs. `GET /ready`?
3. What happens on `SIGTERM` in `backend/src/server.js`?
4. Why does `nginx-lb.conf` return `404` on `/metrics`?
5. What does `frontend/nginx.conf` return when a user reloads `/documents/123` directly in the browser?

### Technical Questions
6. Trace the exact startup sequence in `backend/src/server.js` (`require.main === module` and `startServer()`).
7. Explain why `/auth/refresh` has its own rate limiter (`600 / 15m`) excluded from the `/auth` sign-in limiter (`30 / 15m`).
8. Why does `nginx-lb.conf` configure `location /export/` without `http_503` in `proxy_next_upstream`?
9. Explain the ordering inside `shutdown()` (`backend/src/server.js:215-240`): why must `io.disconnectSockets(true)` happen *before* `collab.flushAll()` and `coordination.drain(5000)`?
10. What happens when `redis.sub` emits `"ready"` after a reconnect (`backend/src/server.js:208-211`)?

### Source-Code Navigation Exercises
11. Open `backend/src/server.js` lines 126–148 and map every rate limiter to its routes.
12. Open `backend/src/server.js` lines 188–197 and trace how `version_unique_index` metric is populated at startup.
13. Open `deploy/nginx-render-proxy.conf` and check which two paths are allowed and what happens to all other paths.
14. Open `docker-compose.yml` lines 8–74 and list at least five container hardening flags applied to `backend` and `renderer`.
15. Open `frontend/Dockerfile` and trace how `REACT_APP_*` environment variables flow into both the Webpack bundle and `ode-csp.inc`.

### Practical Scenarios
16. **Scenario**: You deploy `backend` in `NODE_ENV=production` with `JWT_SECRET="super-secret-jwt-key-change-me"`. What happens when `node src/server.js` starts?
17. **Scenario**: During a rolling deploy, you run `docker kill -9 backend1` instead of `docker compose stop backend1` (`SIGTERM`). What cleanups in `backend/src/server.js:215-240` are skipped, and how do other nodes recover?
18. **Scenario**: You change `PUBLIC_API_ORIGIN` in `.env` and run `docker compose up -d` without `--build`. Why does the browser still call the old API URL?

### Interview-Style Questions
19. Walk through the complete Docker Compose network topology, highlighting how `render-proxy` isolates `renderer` from MongoDB and Redis.
20. Explain how ODE's HTTP + Socket.IO graceful shutdown achieves zero lost acknowledged updates during rolling restarts.

---

## Chapter 05 — Complete Folder & File Structure

### Basic Questions
1. Where do Mongoose models live vs. Express route handlers vs. domain services?
2. What is the difference between `frontend/src/components/` and `frontend/src/components/ui/`?
3. Where is the build-time CSP generator script located?
4. What is the purpose of `backend/scripts/migrate-version-index.js`?
5. Where do Playwright end-to-end smoke scripts live?

### Technical Questions
6. Why must `Comment.replies.userId` and `Document.collaborators.userId` specify `ref: "User"` in their Mongoose schemas?
7. What is `backend/src/services/presenceService.js`, and why is it no longer used in multi-instance presence?
8. Explain why `frontend/src/lib/` modules do not import React.
9. What happens if someone removes `React.memo` from `frontend/src/components/EditorToolbar.js`?
10. Why does `renderer/server.js` dynamically resolve `./pdfRenderCore` vs `../backend/src/services/pdfRenderCore`?

### Source-Code Navigation Exercises
11. Open `backend/src/models/Comment.js` line 42 and verify `ref: "User"` on `replies.userId`.
12. Open `backend/src/utils/` and summarize the single responsibility of each of the 4 files.
13. Open `frontend/src/hooks/useDocuments.js` and list the 5 operations it returns alongside `documents`, `loading`, and `error`.
14. Open `backend/src/services/documentStore.js` and identify who uses it.
15. Open `backend/test/helpers/` and list the 6 test helper files.

### Practical Scenarios
16. **Scenario**: You want to add a new "Word/Character Goal" badge in the editor footer. Which frontend files should you inspect/edit?
17. **Scenario**: You want to add a new rate-limited endpoint `POST /documents/:id/archive`. Which 3 backend directories will you touch?
18. **Scenario**: You notice duplicate user avatars in `ShareModal` showing `"undefined"`. Which Mongoose model `.populate()` paths and schema `ref`s should you check?

### Interview-Style Questions
19. How does ODE's folder layout enforce clean separation between transport (`routes/`, `sockets/`), business logic (`services/`), and persistence (`models/`)?
20. Describe a real production bug from `FINAL_PRODUCT_AUDIT.md` that slipped past unit-test mocks because of `fakeModels.js`'s structure.

---

## Chapter 06 — Complete Frontend Internals

### Basic Questions
1. How does `EditorRoute` in `App.js` ensure editor state never leaks when switching documents?
2. Where is the 15-minute access JWT stored in the browser?
3. Which component renders the "Saved / Saving… / Offline / View only" pill?
4. What API does `FindReplaceBar.js` use to highlight search matches without modifying Quill's content?
5. What happens when `LoginPage.js` detects that `containerRef.current.children.length === 0` after 1.5 seconds?

### Technical Questions
6. Why does `AuthContext.js` use `setToken((prev) => prev || data.token)` when applying a refreshed token?
7. Explain how `TextEditor.js` mounts and cleans up Quill safely under React 18 `StrictMode` double-invocation.
8. Why does `TextEditor.js` maintain both React state (`role`, `saveState`) and `useRef` mirrors (`editableRef`, `unsavedRef`, `epochRef`)?
9. How does `Dialog.js` implement accessible focus trapping and focus restoration?
10. Explain why `PAGE_HEIGHT = 1056` and `GAP = 32` are used in `TextEditor.js`, and how `canvasWidth < 880` (`PAGES_MIN_WIDTH`) changes layout.

### Source-Code Navigation Exercises
11. Open `frontend/src/AuthContext.js` lines 27–66 and trace the 80% refresh timer formula and `navigator.locks` usage.
12. Open `frontend/src/lib/api.js` lines 24–58 and trace how a `401` response triggers one transparent retry.
13. Open `frontend/src/TextEditor.js` lines 869–880 (`focusComment`) and explain why it calls `withLivePositions` synchronously instead of reading `commentsLive`.
14. Open `frontend/src/components/SidePanel.js` lines 98–106 and read the comment explaining why `setActing(false)` does not reset `confirmingDelete`.
15. Open `frontend/src/components/ui/Menu.js` lines 23–51 and trace keyboard navigation (`ArrowDown`, `ArrowUp`, `Escape`, `Tab`).

### Practical Scenarios
16. **Scenario**: A developer puts `token` (which updates every 12 minutes) directly into `TextEditor.js`'s Socket.IO `useEffect` dependency array and updates `setToken(data.token)` unconditionally on refresh. What breaks every 12 minutes?
17. **Scenario**: Clicking the "Undo" button in the formatting row blurs the editor and loses the user's text selection. What event handler on `TextEditor.js:1062` prevents this?
18. **Scenario**: A user switches from Dark Page to Paper Page in the `More actions` menu. Trace how `document.documentElement.dataset.page` changes styles without re-rendering Quill's content.

### Interview-Style Questions
19. How do you safely integrate an imperative DOM-mutating library like Quill 2 into a declarative React 18 application?
20. Explain how `AuthContext.js` and `lib/api.js` achieve XSS-resistant access tokens with seamless multi-tab refresh and `401` retry.

---

## Chapter 07 — Core Algorithms & Implementation

### Basic Questions
1. What is a Yjs **State Vector**, and what does `Y.encodeStateAsUpdate(ydoc, remoteSV)` return?
2. Why does `CollabSession.sync()` check `if (missing.length > 2)` before calling `_send(missing)`?
3. What is a MongoDB **fencing token** (`collabFence`), and when is it incremented?
4. In `commentAnchor.js`, what `assoc` values are passed for `start` vs `end` of `Y.createRelativePositionFromTypeIndex`?
5. What hash algorithm and canonicalization step does `drafts.js` `hashContent()` use?

### Technical Questions
6. Trace `rebaseDraft(Delta, baseOps, draftOps, currentOps)` mathematically: what do `mine`, `theirs`, and `theirs.transform(mine, true)` represent?
7. Explain the 3-step `assertHolder(claim)` → `CollabUpdate.create` → `assertHolder(commit)` sequence in `collabService.js`. Why is `claim` `{ durable: false }` (`w: 1`) while `commit` is `{ durable: true }` (`w: "majority"`)?
8. Why does `indexText()` (`collabService.js:450`) map non-string inserts to `\uFFFC` instead of using `ytext.toString()`?
9. Explain how `sessions.rotate()` distinguishes a benign multi-tab concurrent refresh race from stolen refresh-token replay.
10. How does `compactLocked()` remain crash-safe if the server crashes between `CollabUpdate.create(merged)` and `CollabUpdate.deleteMany(old)`?

### Source-Code Navigation Exercises
11. Open `backend/src/services/collabService.js` lines 249–270 and trace how duplicate updates are detected and handled.
12. Open `backend/src/services/fencing.js` lines 72–84 (`assertHolder`) and identify the exact filter and update operator used.
13. Open `backend/src/services/coordination.js` lines 29–30 and inspect the two Lua scripts (`RELEASE` and `RENEW`). Why do both check `redis.call("get", KEYS[1]) == ARGV[1]`?
14. Open `backend/src/services/deltaConverters.js` lines 15–17 and 48–66 to see how URLs and CSS colors are sanitized.
15. Open `backend/src/utils/tokenBucket.js` and trace what `take()` returns when tokens are available vs. exhausted.

### Practical Scenarios
16. **Scenario**: In `commentAnchor.js`, someone changes `end` from `assoc = -1` to `assoc = 0`. A user highlights `"hello"` in `"hello world"`, submits a comment, and then types `"!"` immediately after `"o"`. What undesirable behavior happens?
17. **Scenario**: Two versions of a 3,000,000-character document are compared via `GET /versions/1/compare`. What happens in `diffService.js` and what HTTP status is returned?
18. **Scenario**: A process pauses during `append-commit` after `CollabUpdate.create` succeeded in the *current* epoch, and another instance increments `collabFence` meanwhile. What does `discardDeadEpochRow` return and what does `collaborationSocket.js:357` do?

### Interview-Style Questions
19. Explain Martin Kleppmann's fencing problem in the context of ODE's Redis locks and MongoDB `collabFence`.
20. Compare how ODE resolves concurrent edits live (Yjs CRDT) vs. offline closed-tab drafts (Quill Delta OT). Why couldn't one mechanism handle both?

---

## Chapter 08 — Data Flow & Execution Pipelines

### Basic Questions
1. How long does `CollabSession` batch local keystrokes (`BATCH_MS`) before emitting `yjs-update`?
2. How long does `collabService` debounce `Document.content` materialization (`COLLAB_MATERIALIZE_MS`)?
3. Which HTTP endpoint issues a single-use OAuth replay-protection nonce?
4. What Socket.IO event tells connected clients that a document was restored to an earlier version?
5. What happens before `exportAs()` in `TextEditor.js` calls `downloadFile()`?

### Technical Questions
6. Trace the complete path of a keystroke from Quill `text-change` to peer screen update across two different backend instances.
7. Trace what happens on `POST /auth/logout` across REST, MongoDB (`User` & `Session`), Redis adapter, and live WebSockets.
8. Trace what happens when a client's `CollabSession` receives `{ ok: false, code: "rate", retryAfterMs }` from `yjs-update`.
9. Trace how `GET /comments/:documentId` handles a comment whose `anchor.epoch` is older than `room.epoch`.
10. Trace how `GET /export/:id/pdf` guarantees it exports the latest acknowledged collaborative edits even if `scheduleMaterialize` hasn't fired yet.

### Source-Code Navigation Exercises
11. Open `frontend/src/lib/collabSession.js` lines 109–158 and trace `_local` → `_flushOutbox` → `_send` → `_failed`.
12. Open `backend/src/sockets/collaborationSocket.js` lines 299–321 (`yjs-sync`) and list every guard checked before calling `collab.sync`.
13. Open `backend/src/routes/versionRoutes.js` lines 154–221 (`restore`) and number the operations executed inside `withLock`.
14. Open `backend/src/routes/commentRoutes.js` lines 28–31 (`notifyChanged`) and find every route that calls it.
15. Open `backend/src/services/pdfService.js` lines 28–62 (`buildHtml`, `renderRemote`) and trace every validation applied to the renderer response.

### Practical Scenarios
16. **Scenario**: User A opens `/documents/123` while User B is actively typing on `backend2`. Why does User A's initial `GET /documents/123` see edits User B made 200 ms ago even though `COLLAB_MATERIALIZE_MS` is `1000 ms`?
17. **Scenario**: A user clicks `Save checkpoint` while their WebSocket is disconnected. Trace what `submitCheckpoint()` in `TextEditor.js:766-782` does.
18. **Scenario**: A client sends the legacy `save-document` Socket.IO event from an old cached tab. What response does `collaborationSocket.js:370` return?

### Interview-Style Questions
19. Trace the full lifecycle of an offline edit from disconnect → typing → tab close → reopen → 3-way recovery merge → server persistence.
20. Explain how `versionRoutes` and `collabService` coordinate an atomic version restore without losing pre-restore work or letting stale clients corrupt the new epoch.


---

## Chapter 09 — State Management & Internal Data Structures

### Basic Questions
1. Why is `AuthContext`'s `liveToken` stored in a module variable in `lib/api.js` rather than `localStorage`?
2. Which field on `Document` tracks the current collaboration epoch?
3. What is the difference between `CollabUpdate`'s two MongoDB indexes?
4. Are `Version` documents ever updated or deleted individually?
5. What are the valid values of `Comment.resolved` and `Document.collaborators[].role`?

### Technical Questions
6. Explain the state transition difference in `CollabSession.disconnected()` when `needsPush` is `true` vs. `false`.
7. What do `Document.collabMaterializedSeq`, `Document.collabHeadSeq`, and `Document.collabFence` each represent, and how do they interact in `flushInner()`?
8. Explain how `clientView()` in `documentRoutes.js` protects `Document.starredBy` privacy.
9. Why does `CollabUpdate` use a `partialFilterExpression: { seq: { $type: "number" } }` on its unique index?
10. How does `lockContext.js` (`AsyncLocalStorage`) preserve outer document locks if a function acquires nested locks on two different documents?

### Source-Code Navigation Exercises
11. Open `backend/src/models/Document.js` and list all 12 schema fields of `DocumentSchema`.
12. Open `backend/src/models/Session.js` and inspect the two expiration fields (`expiresAt` TTL index vs `absoluteExpiresAt`).
13. Open `backend/src/models/Version.js` and verify which fields are `immutable: true` and why `originalVersionNumber` exists.
14. Open `frontend/src/lib/collabSession.js` lines 27–52 and list every instance property initialized in the `CollabSession` constructor.
15. Open `backend/src/services/collabService.js` lines 328–344 (`flushInner`) and trace how it decides whether a document is `behind`.

### Practical Scenarios
16. **Scenario**: A user has `saveState === "saved"` and loses Wi-Fi. What does `EditorStatus.js` display? Now they type 3 words offline. What does `EditorStatus.js` display now?
17. **Scenario**: An external script inserts a `CollabUpdate` row without a `seq` field (like Phase 3 legacy rows). Will MongoDB's unique `{ documentId, epoch, seq }` index reject multiple `seq`-less rows? Why or why not?
18. **Scenario**: A bug causes `CollabSession` to forget to increment `this.generation` inside `reset(epoch)`. What happens if a delayed ACK from the old epoch arrives right after reset?

### Interview-Style Questions
19. Walk through the `CollabSession` state machine (`Joining`, `Syncing`, `Saved`, `Dirty`, `Saving`, `Error/Retry`, `Offline`, `Blocked: Stale`, `Blocked: Forbidden`) and explain what triggers each transition.
20. Explain how ODE's three-tier state ownership (Browser RAM + `localStorage`, Backend Ephemeral Rooms + `AsyncLocalStorage`, MongoDB Durable Collections) stays consistent across crashes.

---

## Chapter 10 — Performance & Optimization

### Basic Questions
1. How many milliseconds does `CollabSession` wait to batch local keystrokes into one `yjs-update`?
2. What is the default compaction interval `COLLAB_COMPACT_EVERY` in `collabService.js`?
3. Why does `GET /documents` pass `.select("-content")` to Mongoose?
4. What does `frontend/nginx.conf` set for `/static/` cache headers vs. `/index.html`?
5. What is the default PDF export concurrency limit (`PDF_CONCURRENCY`) and queue size (`PDF_QUEUE`)?

### Technical Questions
6. Explain the B3 defect described in `documentRoutes.js:39-42` and how `collab.flushFor(ids)` fixed it.
7. Why does `coordination.js` maintain an in-process `local` Promise Map in front of Redis `SET NX PX`?
8. Explain why `rangeHighlight.js` (`CSS.highlights`) is dramatically faster and cleaner for Find & Replace than `quill.formatText`.
9. What are the exact size caps (`MAX_HASH_LENGTH`, `MAX_BASE_LENGTH`) in `TextEditor.js`, and what degrades gracefully above them?
10. Why does `backend/load/lib.js` track `genLagMs` during load tests?

### Source-Code Navigation Exercises
11. Open `frontend/src/TextEditor.js` lines 56–62 and verify all performance/size constants.
12. Open `backend/src/services/collabService.js` lines 351–365 and compare `flushAll()` vs `flushFor()`.
13. Open `backend/src/services/pdfRenderCore.js` lines 29–44 (`acquire`, `release`) and trace what happens when the 9th concurrent PDF export request arrives.
14. Open `backend/load/eld-hook.js` (read it) to see how backend event-loop delay is sampled during load tests.
15. Open `deploy/nginx-lb.conf` line 13 and check the upstream `keepalive` setting.

### Practical Scenarios
16. **Scenario**: 20 users simultaneously click "Export PDF" on a single 2-core server (`PDF_CONCURRENCY=2`, `PDF_QUEUE=6`). How many succeed/wait, how many immediately fail, and what HTTP status + header do rejected callers get?
17. **Scenario**: A user opens a 600,000-character document and edits it. Looking at `TextEditor.js:230-233`, what happens to `ackedHashRef` and `ackedContentRef` during `markAcked()`?
18. **Scenario**: You notice CPU spikes on React re-renders every time remote cursor typing updates `typing` state in `TextEditor.js`. Why doesn't `EditorToolbar.js` re-render on those state updates?

### Interview-Style Questions
19. Walk through all performance optimizations spanning the client outbox, server materialization, log compaction, scoped dashboard flushing, and Nginx caching.
20. If you needed to eliminate MongoDB's 16 MB BSON document bottleneck for image-heavy documents, how would you redesign image storage without weakening `ode-renderer`'s network isolation?

---

## Chapter 11 — Testing & Quality Engineering

### Basic Questions
1. Which test runner does the backend use vs. the frontend?
2. What does `backend/test/helpers/fakeModels.js` replace?
3. How many integration test files live in `backend/test/integration/`?
4. What does `.github/workflows/ci.yml` do if any integration test is skipped?
5. Which tool runs the end-to-end browser tests in `qa/browser-*.js`?

### Technical Questions
6. Why could `fakeModels.js` unit tests never catch a missing Mongoose `ref: "User"` or an invalid partial unique index?
7. Explain what `backend/test/helpers/freeze-hook.js` (`ODE_FREEZE=1`) enables in `fencing.test.js` and `failures.js`.
8. How does `qa/stack-smoke.js` guarantee that Peer A's socket is on `backend1` and Peer B's socket is on `backend2` behind Nginx?
9. Why does `ci.yml` install `poppler-utils` in the `backend` and `integration` jobs?
10. What does `ci.yml`'s `images` job assert about Redis keys (`ode:lock:*`) after `docker compose stop backend1`?

### Source-Code Navigation Exercises
11. Open `.github/workflows/ci.yml` and list all 4 CI jobs and their failure conditions.
12. Open `backend/test/integration/mongo.test.js` lines 1–26 and see how `MONGO_TEST_URI` vs `MONGOD_BIN` toggles skipping.
13. Open `frontend/src/__tests__/auth.test.js` and list all 6 test cases.
14. Open `backend/load/failures.js` lines 19–65 and list at least 8 of the 12 fault-injection scenarios.
15. Open `FINAL_PRODUCT_AUDIT.md` §4–6 and list what was verified vs. what remained unverified externally.

### Practical Scenarios
16. **Scenario**: You add a new `.populate("resolvedBy", "name")` call in `commentRoutes.js` and all `backend/test/*.test.js` unit tests pass. What must you still verify against real MongoDB (`test/integration/`), and why?
17. **Scenario**: A developer runs `npm test` in `backend/` on a CI runner without `MONGOD_BIN` set. Does `npm test` run `test/integration/*.test.js`? Check `backend/package.json` `"scripts"`.
18. **Scenario**: In `frontend/src/__tests__/collab.test.js`, you remove `setupTests.js`'s `globalThis.crypto` polyfill. Which test library throws immediately and why?

### Interview-Style Questions
19. Explain ODE's 5-layer testing pyramid from Jest/`FakeQuill` unit tests up to multi-process Sentinel/ReplicaSet chaos injection (`failures.js`).
20. How do you test distributed split-brain fencing deterministically without relying on flaky `sleep()` timing?

---

## Chapter 12 — Complete Engineering Interview Preparation

### Basic Questions
1. How long is the access JWT lifetime by default, and where is it configured?
2. What is the purpose of the 30-second, 2-minute, and 5-minute interview pitches in Chapter 12?
3. How does `backend/src/server.js` compare `METRICS_TOKEN` safely against timing attacks?
4. What happens if `GOOGLE_CLIENT_ID` is undefined in `authRoutes.js`?
5. Why does `Avatar.js` set `referrerPolicy="no-referrer"`?

### Technical Questions
6. Explain why `authRoutes.js` sets `Cache-Control: no-store` on `/nonce`, `/google`, and `/refresh`.
7. Why does `TextEditor.js` delay `socket.disconnect()` by `600 ms` during unmount cleanup?
8. Explain the difference between `PATCH /documents/:id/share/:userId` (`role: "owner"`) and `POST /documents/:id/transfer-ownership`.
9. Why does `TextEditor.js` pass `auth: (cb) => cb({ token: getLiveToken() || token })` as a function to `io()` instead of a static object?
10. Why does `security-headers.inc` set `Cross-Origin-Opener-Policy: same-origin-allow-popups` instead of `same-origin`?

### Source-Code Navigation Exercises
11. Open `backend/src/routes/authRoutes.js` lines 31–46 and locate the fail-closed check on `GOOGLE_CLIENT_ID`.
12. Open `backend/src/services/ownership.js` and read the aggregation pipeline that swaps `owner` and `collaborators`.
13. Open `frontend/src/TextEditor.js` lines 458–487 and explain why `retryLater()` exists alongside Socket.IO's built-in reconnection.
14. Open `backend/src/routes/shareRoutes.js` lines 139–167 and verify whether a non-collaborator existing user can receive ownership via `/transfer-ownership`.
15. Open `backend/src/utils/logger.js` line 9 and check the full `SENSITIVE` regex.

### Practical Scenarios
16. **Scenario**: An interviewer asks: "Your app uses JWTs. How can a user actually log out immediately?" Trace the exact 3-layer revocation mechanism in ODE.
17. **Scenario**: An interviewer asks: "Why didn't you just use `SKIP` or `OFFSET` pagination for version history?" Explain `versionRoutes.js` keyset cursor pagination (`?before=`).
18. **Scenario**: An interviewer probes: "What happens if an attacker intercepts an old `ode_rt` cookie and replays it 2 minutes after the user refreshed?" Trace `sessions.js:54-61` + `authRoutes.js:118`.

### Interview-Style Questions
19. Deliver the 2-minute architectural pitch of ODE in your own words without looking at the handbook, hitting all 5 core pillars (CRDT, Fencing, Epochs, Sessions, Isolated Renderer).
20. If tasked with scaling ODE to 500 concurrent editors on a *single* document, explain why `withLock(documentId)` becomes the bottleneck and propose a leader-pinned group-commit redesign.

---

## Chapter 13 — Developer Operations & Troubleshooting

### Basic Questions
1. Why must the frontend dev server be started with `PORT=3001 npm start` when running locally alongside the backend?
2. Which URLs serve web vs. API/WebSockets in the Docker Compose stack?
3. What is the difference between `--apply` and `--apply --renumber` in `migrate-version-index.js`?
4. Why does `docker-compose.ha.yml` require generating `deploy/ha/mongo-keyfile` with `chmod 400`?
5. What does `GET /ready` return during graceful shutdown?

### Technical Questions
6. Explain the Sentinel `-failover-abort-no-good-slave` failure scenario documented in `RUNBOOKS.md` §4 and how an operator recovers from it.
7. Why must you NEVER restart two Redis nodes simultaneously during maintenance (`RUNBOOKS.md` §2)?
8. During MongoDB backup (`RUNBOOKS.md` §7), why is `--oplog` required for point-in-time consistency on a replica set, and why is Redis *not* backed up?
9. Explain how `backend/scripts/migrate-version-index.js` handles duplicate version numbers without deleting or altering revision content, and how `--rollback` works.
10. Why does `docker-compose.yml` set `stop_grace_period: 20s` when `SHUTDOWN_TIMEOUT_MS` is `15000`?

### Source-Code Navigation Exercises
11. Open `backend/scripts/migrate-version-index.js` lines 68–96 (`renumber`) and trace how `versionmigrationlog` records changes.
12. Open `docker-compose.ha.yml` and list the exact service names and replica/sentinel counts.
13. Open `RUNBOOKS.md` §0 and list the 5 health checks required after any incident.
14. Open `backend/src/config/origins.js` and trace how `CLIENT_ORIGIN` and `SOCKET_URL` are resolved.
15. Open `deploy/mongo-init.js` and check what least-privilege role the application MongoDB user (`ode_app`) receives.

### Practical Scenarios
16. **Scenario**: A user reports that clicking `/login` shows "Welcome to Docs" with no Google button. Walk through the exact 5-point diagnostic checklist (`LoginPage.js`, DevTools, Shields, Cloud Console Origins, `.env`).
17. **Scenario**: `docker compose ps` shows `backend1` healthy, but `curl http://localhost:8081/ready` returns `503` with `{"mongo":"up","redis":"down","reason":"subscriber-not-ready"}`. What is wrong?
18. **Scenario**: After running `node scripts/migrate-version-index.js`, exit code is `2` with `duplicate groups: 3`. What command safely resolves them and creates the unique index?

### Interview-Style Questions
19. Walk through your incident response playbook for a sudden MongoDB primary `SIGKILL` during peak collaborative editing.
20. Explain why Redis data loss (wiping Redis completely and restarting it empty) causes zero permanent document loss in ODE.

---

## Chapter 14 — Feature Modification Cookbook

### Basic Questions
1. How many Non-Negotiable Project Invariants are listed at the start of Chapter 14?
2. Which three backend/frontend files must be updated when adding a new rich-text format to Quill's toolbar?
3. Why must new operational metrics in `utils/metrics.js` never include `documentId` or `userId` in metric names?
4. Which existing helper in `deltaConverters.js` converts a Delta to plain text (`Recipe 8`)?
5. Why must `ode-security-headers.inc` be included inside *every* Nginx `location` block that sets `add_header`?

### Technical Questions
6. Explain why adding a new custom Quill embed (e.g., `{ video: url }`) requires checking `indexText()`, `indexedText()`, and `useOutline()`.
7. Why must a new Socket.IO rate bucket never be stored inside `socket.data`?
8. Explain why Recipe 2 requires updating *both* `shareRoutes.js` `POST` and `PATCH` whitelists *plus* `collaborationSocket.js` and `CollabSession.canEdit`.
9. What invariant is broken if a new REST route runs `collab.flush(id)` before checking `getDocumentAccess`?
10. Why does Recipe 5 warn against auto-applying stale local drafts without saving a server checkpoint first?

### Source-Code Navigation Exercises
11. Open `backend/src/services/deltaConverters.js` lines 178–182 and verify `deltaToPlainText`.
12. Open `frontend/src/lib/rangeHighlight.js` lines 66–72 and inspect `INLINE_FORMATS`.
13. Open `backend/src/sockets/collaborationSocket.js` lines 48–52 and read the comment on `buckets` vs `socket.data`.
14. Open `frontend/nginx.conf` and verify how `ode-security-headers.inc` is repeated in each `location`.
15. Open `backend/src/routes/exportRoutes.js` lines 26–34 and verify how `guard` enforces auth-and-flush before export.

### Practical Scenarios
16. **Scenario**: A junior engineer adds a new `GET /documents/:id/word-count` route using `[requireAuth]` and calls `collab.flush(req.params.id)` directly on line 1 of the handler before checking `getDocumentAccess`. Which invariant is violated and what attack does it enable?
17. **Scenario**: Someone adds a `highlight` color picker to `EditorToolbar.js` and forgets to check `COLOR` regex in `deltaConverters.js`. What happens when exporting to PDF?
18. **Scenario**: You add a new socket event `ping-room` and attach a `TokenBucket` onto `socket.data.pingBucket`. What breaks on `broadcastPresence()` across two backend instances?

### Interview-Style Questions
19. How do you ensure a new feature added across REST + WebSockets + UI cannot introduce a privilege-escalation or split-brain bug?
20. Walk through how you would add Plain-Text (`.txt`) export end-to-end while adhering to all 8 invariants.

---

## Chapter 15 — Architecture Decision Records (ADRs)

### Basic Questions
1. What does ADR-001 document?
2. According to ADR-004, what three MongoDB connection options are set explicitly?
3. What problem does ADR-005 (`restoreCount` epochs) solve?
4. Why does ADR-006 keep access JWTs out of `localStorage`?
5. What does ADR-008 say about Socket.IO transports and Nginx load balancing?

### Technical Questions
6. Summarize the problem, chosen approach, and trade-offs of ADR-003 (Advisory Redis Leases + Durable MongoDB Fencing).
7. Why did ADR-007 accept the operational cost of two extra containers (`render-proxy` and `renderer`)?
8. What are the consequences and future reconsideration conditions of ADR-008 (WebSocket-only transport)?
9. How does ADR-009 (`Y.RelativePosition` + `U+FFFC`) prevent comment drift after concurrent edits and images?
10. List four places where ADR-010 (Fail-Closed Guards) refuses execution rather than degrading silently.

### Source-Code Navigation Exercises
11. Open `backend/src/config/db.js` lines 13–20 and confirm ADR-004's exact code.
12. Open `backend/src/services/fencing.js` lines 1–20 and match the header comment to ADR-003.
13. Open `backend/src/services/pdfService.js` lines 1–3 and match the comment to ADR-007.
14. Open `frontend/src/AuthContext.js` lines 14–17 and match the comment to ADR-006.
15. Open `backend/src/routes/shareRoutes.js` line 61 and match the fail-closed fix to ADR-010.

### Practical Scenarios
16. **Scenario**: An architect suggests changing ADR-002 (append-only `CollabUpdate` + lazy materialization) to write `Document.content` synchronously on every keystroke and drop `CollabUpdate`. What breaks?
17. **Scenario**: A security team requires `COOKIE_SAMESITE=none` in production. Under ADR-010 (`production.js`), what companion setting is mandatory?
18. **Scenario**: An ops team wants to run 2 backend instances without Redis (`REDIS_URL` unset) behind Nginx. Which ADR explains why startup logs a loud warning and why data corruption would occur?

### Interview-Style Questions
19. Pick any two ADRs from Chapter 15 and defend both their chosen designs and their honest trade-offs.
20. When would you revisit ADR-001 (Quill 2 + Yjs) or ADR-008 (WebSocket-only) in a future v2 product?

---

## Chapter 16 — Glossary

### Basic Questions
1. Define **Collaboration Epoch (`restoreCount`)**.
2. Define **Materialized View (`Document.content`)**.
3. Define **Tombstone** in a CRDT.
4. Define **SSRF** in the context of PDF export.
5. Define **Token Bucket**.

### Technical Questions
6. Explain the difference between **Claim** (`w: 1`) and **Commit** (`w: "majority"`) in `assertHolder`.
7. What is **Embed Index Space (`\uFFFC`)**, and where is it used on the backend vs. frontend?
8. Explain **Refresh Token Theft Detection** using `refreshHash` and `prevHash`.
9. What is **`AsyncLocalStorage`**, and why is it paired with `coordination.withLock`?
10. Contrast **Liveness (`/health`)** vs. **Readiness (`/ready`)**.

### Source-Code Navigation Exercises
11. Locate `EMBED` in `backend/src/services/textStats.js` and `backend/src/services/collabService.js`.
12. Locate `CSRF` header constant in `frontend/src/AuthContext.js` and `csrfOk` in `backend/src/services/sessions.js`.
13. Locate `safeFilename` in `backend/src/services/deltaConverters.js` and check its maximum length and regex.
14. Locate `TokenBucket` in `backend/src/utils/tokenBucket.js` and check how `Math.ceil` computes retry wait time.
15. Locate `FENCE_LOST` in `backend/src/services/fencing.js` and see which routes catch `err.code === "FENCE_LOST"`.

### Practical Scenarios
16. **Scenario**: Explain "Split-Brain" and "Fencing Token" to a junior developer using ODE's exact document-editing context.
17. **Scenario**: Explain why "CRDT State Vector" makes `yjs-sync` efficient compared to sending the full document.
18. **Scenario**: Explain what "Fail Closed" means in `production.js`, `coordination.js`, and `authRoutes.js`.

### Interview-Style Questions
19. Contrast `w: "majority"` + `journal: true` + `readConcern: "majority"` against MongoDB defaults (`w: 1`, `readConcern: "local"`).
20. Explain how CSS Custom Highlight API (`CSS.highlights`) differs from DOM mutation highlights in rich-text editors.

---

## Chapter 17 — Progressive Learning Roadmap

### Basic Questions
1. What are the 7 mastery levels in Chapter 17?
2. Which level focuses on operating the app locally with `e2e-server.js`?
3. Which level focuses on tracing a single keystroke through all modules?
4. At which level do you practice adding a new feature like `.txt` export?
5. Which level prepares you for 30s/2m/5m technical interviews?

### Technical Questions
6. Why does Level 2 emphasize `yQuill.js`'s 53-line size before diving into Level 4 internals?
7. What prerequisite understanding from Levels 3–4 is required before safely executing Level 5 modifications?
8. What major hypothetical architectural extensions are suggested at Level 6?
9. Why does Level 4 require reading `fencing.js` alongside `coordination.js`?
10. How does Level 5 build independent debugging confidence?

### Source-Code Navigation Exercises
11. Verify that `deltaToPlainText` exists in `backend/src/services/deltaConverters.js` for the Level 5 exercise.
12. Open `backend/test/e2e-server.js` and verify how Level 1's Ada/Grace/Alan accounts are created.
13. Open `docs/engineering-handbook/references/feature-to-code-map.md` and trace how it supports Level 3 navigation.
14. Open `docs/engineering-handbook/references/command-reference.md` and identify the command for running a single backend test file.
15. Open `FINAL_PRODUCT_AUDIT.md` (referenced in Level 6) and note which areas are marked `MISSING` or `UNTESTED`.

### Practical Scenarios
16. **Scenario**: A new engineer joins your team and wants to jump straight to rewriting `collabService.js` on Day 1. Use the 7-level roadmap to structure a safe 1-week onboarding plan instead.
17. **Scenario**: You are preparing for a senior backend interview tomorrow and have only 2 hours. Which chapters and roadmap levels should you prioritize?
18. **Scenario**: You want to verify your Level 5 debugging mastery using `backend/test/e2e-server.js`. How can you test offline recovery and backend restart locally in your browser?

### Interview-Style Questions
19. How do you approach learning a complex unfamiliar codebase systematically? (Demonstrate using ODE's 7-level roadmap.)
20. If you had to mentor a teammate on adding real-time collaborative features safely to ODE, what core invariants and tests would you require them to master first?


---

# PART 1 ANSWER KEYS (ATTEMPT EXERCISES FIRST!)

## Answer Key — Chapter 00
1. Collaborative rich-text document editor; explicitly excludes AI features (`README.md:5`).
2. `owner`, `editor`, `commenter`, `viewer` (`access.js:8-11`).
3. Last-write-wins overwrites concurrent edits from another user.
4. MongoDB is the sole durable store; Redis (standalone or Sentinel) enables multi-instance coordination.
5. Via More actions → Download as: PDF, Word (`.docx`), Markdown (`.md`) (`exportRoutes.js`).
6. To hide document existence from strangers (prevents IDOR probing) (`documentAccess.js:6-7,20-22`).
7. `CollabUpdate` is the append-only binary Yjs log; `Document.content` is a lazily materialized Quill Delta view.
8. Enforces the "No AI features" product scope in automated browser QA.
9. Copies `title` (+ `" (copy)"`), `content`, `snippet`, `wordCount`; leaves behind `collaborators`, `starredBy`, comments, and version history (`documentRoutes.js:80-93`).
10. `shareRoutes.js` calls `revalidate()`, emitting `access-revoked` across all instances and ejecting the socket (`collaborationSocket.js:137-143`).
11. `POST /:id/duplicate` (`documentRoutes.js:80-97`): appends `" (copy)"`, sliced to `MAX_TITLE = 200`.
12. `documentAccess.js:17`; `getDocumentAccess` runs first with `"owner collaborators"` so strangers cannot trigger `collab.flush` lock/DB work (`line 15`).
13. Comment author (`req.comment.userId === req.user.userId`) or document `owner` (`commentRoutes.js:189-194`).
14. `/login`, `/`, `/documents/new`, `/documents/:id`, plus `*` → `/` (`App.js:81-108`).
15. Ada Lovelace, Grace Hopper, Alan Turing; ports `:3000` (API), `:3001` (built SPA), `:3002` (test fault-control).
16. No Workspace/Team model exists (`FINAL_PRODUCT_AUDIT.md` §1 Area 8); would require `Workspace` model, membership roles, and updating `access.js` + `documentRoutes.js`.
17. No: `PUT /:id/star` (`documentRoutes.js:106`) passes `{ timestamps: false }` so `updatedAt` is untouched.
18. `e2e-server.js:61-65` serves static files from `frontend/build`; without `npm run build`, requests fail/ENOENT.
19. Concise synthesis: Yjs CRDT merges concurrent/offline edits, `CollabUpdate` appends with `w:"majority"` before ack/relay under Redis leases + MongoDB `collabFence`, `restoreCount` isolates epochs, `HttpOnly` rotating cookies secure sessions.
20. Shared `services/access.js` (`getDocumentAccess`, `canEdit`, `canComment`) invoked by `withDocumentAccess` on REST and on `join-document`, `yjs-sync`, every `yjs-update`, `revalidateLocal`, and 30 s sweep on WebSockets.

## Answer Key — Chapter 01
1. Node `22` (min `18+`), MongoDB `7.0`, Redis `7.2`.
2. `2.5 MB` (`MAX_IMAGE_BYTES = 2.5 * 1024 * 1024` in `TextEditor.js:57`), stored as base64 Data URIs inside Delta ops.
3. Refusing requests (`503` / error ack) when Redis is configured and unreachable, rather than running unlocked.
4. No—revisions are immutable; restoring adds a new `kind: "restore"` revision after snapshotting pre-restore state.
5. `GET /ready` returns HTTP `503` with `ready: false`.
6. Any 4: `1mb` Express JSON (`backend/src/server.js:83`), `10MB` Socket.IO frame (`collaborationSocket.js:43`), `8MB` Yjs update (`collabService.js:31`), `2,000,000` diff chars / `4000 ms` (`diffService.js:4-5`), `PDF_CONCURRENCY=2`/`QUEUE=6`/`TIMEOUT=30s`, `20` local drafts / `30` days.
7. `metrics.js` uses fixed metric names without user/doc IDs; `nginx-lb.conf:28` returns `404` on `/metrics`.
8. `collabService.discardRoom(documentId)` drops the in-memory room on any write/fence error so the next op rebuilds strictly from MongoDB.
9. Missing `JWT_SECRET` or weak prod secrets compromise all auth; missing `GOOGLE_CLIENT_ID` simply makes `/auth/google` return `503` (`backend/src/server.js:252,257`).
10. No workspaces, no leave-doc, no edit-comment, persistent yellow `COMMENT_BG` after resolve/delete, incomplete phone-width dashboard/a11y/Chromium-only testing, external infra/real-Google unverified.
11. `JWT_SECRET` length/placeholder, `CLIENT_ORIGIN` set & not `*`, `GOOGLE_CLIENT_ID` present (filtered to warning), `GOOGLE_NONCE !== "off"`, `COOKIE_SAMESITE=none` requires `TLS_TERMINATED=1`.
12. `express.json({ limit: "1mb" })`; error handler returns `413` JSON, `400` on invalid JSON/4xx, `500` `"Something went wrong"` without stack traces (`backend/src/server.js:83,153-159`).
13. `MAX_COMBINED_CHARS = 2_000_000`, `TIMEOUT_MS = 4000`.
14. `MAX_AGE_MS = 30 days`, `MAX_DRAFTS = 20`, `MAX_BASE_CHARS = 1_000_000`.
15. `MAX = 2`, `QUEUE = 6`, `TIMEOUT_MS = 30000`.
16. No—`w:"majority"` cannot commit with 1 of 3 members; `CollabUpdate.create` fails/times out, `discardRoom` runs, client receives `code: "persist"`, keeps edits locally, and retries on recovery.
17. Previously any unknown role fell through to `"editor"`; `shareRoutes.js:65-67` now rejects anything outside `["viewer", "commenter", "editor"]` with `400`.
18. `MAX_UPDATE_BYTES` (`8 MB`), Socket.IO `maxHttpBufferSize` (`10 MB`), and MongoDB's `16 MB` BSON limit (plus base64 +33% expansion → 12 MB binary = ~16 MB base64).
19. Unlocked multi-instance operation causes silent split-brain log collisions and overwrites; failing closed preserves durability while clients buffer edits offline.
20. Read-only containers prevent persistence of exploits, `ode-renderer` isolates Chromium away from DB/Redis secrets, and `w:"majority"` prevents acknowledging uncommitted data.

## Answer Key — Chapter 02
1. `react` `^18.3.1`, `quill` `^2.0.3`, `yjs` `^13.6.33`, `socket.io-client` `^4.8.1`.
2. `express` `^5.2.1`, `mongoose` `^9.3.0`, `yjs` `^13.6.29`.
3. `docx` (`^9.6.1`).
4. `diff` (`^8.0.4`, `diffWordsWithSpace`).
5. Standalone isolated Chromium PDF HTTP server (`renderer/server.js`); sole dependency is `puppeteer-core` (`^25.16.0`).
6. `yjs` and `lib0` ship ESM modules in `node_modules` that Jest won't transpile unless explicitly excluded from `transformIgnorePatterns`.
7. Bridges Socket.IO rooms/events across backend instances; used by `io.in(id).fetchSockets()` (presence/release) and `io.serverSideEmitWithAck()` (`ode:revalidate`, `ode:close`, `ode:logout`).
8. To omit Chromium and `puppeteer-core` from the API container image when `ode-renderer` handles PDFs.
9. Extracts real client IP from `X-Forwarded-For` according to `TRUST_PROXY` hops/CIDRs for Socket.IO rate limiting.
10. `Quill.register("modules/cursors", QuillCursors)` in `TextEditor.js:54`; `quill.getModule("cursors")` renders `cursor-update` & `cursor-remove` events.
11. `serialize-javascript`, `nth-check`, `postcss`, `underscore`, `svgo`, `webpack-dev-middleware`, and nested `sockjs` > `uuid`.
12. `coordination.js:182` (`require("redis")`) inside `connectStandalone`; line 221 (`require("ioredis")`) inside `connectSentinel`.
13. `Document` (aliased `DocxDocument`), `Packer`, `Paragraph`, `TextRun`, `HeadingLevel`.
14. So deployments using remote `PDF_RENDERER_URL` never load `puppeteer-core` into memory (`pdfService.js:6`).
15. `jsdom` lacks `crypto.getRandomValues`, which `yjs`/`lib0` needs to generate random client IDs.
16. Binary `yjs-sync` and `yjs-update` encoding/decoding will fail or reject as invalid updates.
17. Optional `puppeteer-core` in `backend/package.json`; set `PUPPETEER_EXECUTABLE_PATH` or `CHROME_BIN` (`pdfRenderCore.js:27`).
18. `CI=true` causes `react-scripts build` to treat ESLint warnings as fatal build errors (`.github/workflows/ci.yml:68-71`).
19. `Quill` emits Delta → `yQuill` mutates `Y.Text` → `CollabSession` batches binary Yjs updates over `socket.io-client` → `socket.io` checks JWT & rate bucket → `collabService` locks/fences and writes `CollabUpdate` via `mongoose` → `@socket.io/redis-adapter` relays to peer instances → `yQuill` updates peer Quill.
20. Client-sent user claims can be forged trivially; `OAuth2Client.verifyIdToken` verifies Google's cryptographic RS256 signature, issuer, expiry, and `audience` (`GOOGLE_CLIENT_ID`).

## Answer Key — Chapter 03
1. `Y.Text` natively consumes/emits Quill Delta `{ ops }` (`applyDelta`, `toDelta`).
2. Static `.css` output has zero JS runtime overhead, avoids `<style>` injection under CSP, and toggles themes via CSS custom properties (`tokens.css`).
3. Eliminates HTTP long-polling so Nginx load balances WebSockets round-robin without sticky sessions.
4. CRA is unmaintained by React, requiring Webpack/transitive `overrides` in `package.json`.
5. Closed-tab `localStorage` drafts hold plain Delta JSON without Yjs CRDT clocks, requiring positional `Delta.diff`/`transform`.
6. Yjs merges offline edits deterministically without a central transform server, provides `RelativePosition` anchors, and compacts idempotently (`Y.mergeUpdates`); OT needs central ordering.
7. Redis leases can expire during GC pauses or drop during async Redis failover; `collabFence` + unique `{documentId, epoch, seq}` enforce durable mutual exclusion in MongoDB.
8. `ode-renderer` matches Chromium CSS Paged Media fidelity while isolating untrusted HTML away from DB/Redis credentials and network egress; `pdfkit` lacks full HTML/CSS fidelity.
9. `node-redis` lacked a pub/sub-capable Sentinel client with `role: "master"` and `failoverDetector` (`coordination.js:215`).
10. No DB foreign-key cascades; deleting a document requires explicit `Promise.all` cleanup of `Version`, `Comment`, and `CollabUpdate`.
11. ~40 code lines (`53` total); `quill.on("text-change", onQuill)` and `ytext.observe(onY)`.
12. `deploy/nginx-lb.conf:5-6`.
13. `style-src` needs `'unsafe-inline'` (Quill/GIS inline styles); `script-src` stays strict using `INLINE_RUNTIME_CHUNK=false` (`gen-csp.js:9-12`).
14. `ioredis` moves a client to terminal `"end"` state if disconnected during Sentinel failover; `supervise()` reconnects it with backoff (`coordination.js:194-212`).
15. Demonstrates that losing an un-replicated Redis lock key during failover allows a second instance to take the lock while the first still thinks it holds it.
16. Remove `transports: ["websocket"]` in `TextEditor.js:394` and add `ip_hash;` to `upstream ode_backend` in `deploy/nginx-lb.conf`.
17. ProseMirror/TipTap (with `y-prosemirror`); `yQuill.js` would need hierarchical `Y.XmlFragment`/table node mapping instead of flat `Y.Text`.
18. Variable-shape Delta JSON (`content`), binary `Buffer` logs (`CollabUpdate`), embedded `collaborators`/`replies` arrays, and native MongoDB TTL indexes (`Session`, `AuthNonce`).
19. Yjs CRDT handles live & in-memory offline edits cleanly; `quill-delta` OT handles plain JSON `localStorage` drafts after tab close where CRDT clocks don't exist.
20. Removes Chromium from API image and enforces 4-layer SSRF/RCE defense (`internal: true` network, read-only container, JS off, `data:`-only + proxy blackhole).

## Answer Key — Chapter 04
1. `:8080` (web SPA) and `:8081` (REST API + WebSockets).
2. `/health` returns `{ ok: true, uptimeSec }` (liveness, no DB/Redis checks); `/ready` checks `!shuttingDown`, MongoDB ping, and Redis lock+sub health (`503` if unhealthy).
3. Sets `shuttingDown = true`, stops accepting connections, disconnects sockets, flushes all active Yjs rooms, drains coordination locks, closes Redis & MongoDB, exits `0`.
4. Prevents exposing internal operational metrics publicly (`nginx-lb.conf:28`).
5. `try_files $uri /index.html;` returns the SPA shell so React Router handles the route.
6. `.env` load → `JWT_SECRET` check → `productionProblems()` check → `connectDB()` → `coordination.init()` → attach Redis adapter → check `Version` unique index → listen HTTP → attach `redis.sub` resync hook.
7. Shared NAT users refresh every 12 min; sharing the strict `30 / 15m` login quota would lock legitimate users out.
8. A `503` on `/export/` means renderer queue busy, not a dead backend; `http_503` in `proxy_next_upstream` would falsely trip `max_fails` on healthy backends.
9. Disconnecting sockets triggers `leaveCurrentDocument` → `collab.release()` (`session-end` snapshot + compaction); draining afterwards waits for those operations before Redis/Mongo close.
10. Schedules `io.resyncLocalClients()` after `RESYNC_DELAY_MS` (`500 ms`) so clients run idempotent `yjs-sync` to recover any relays missed while subscriber was down.
11. Global (`600/1m`), `/auth/refresh` (`600/15m`), `/auth` (`30/15m`, skips `/refresh`), `POST /documents` (`60/10m`), share/transfer (`100/15m`), `/export` (`30/10m`), write routes (`120/1m`).
12. `Version.init()` → `Version.collection.indexes()` → checks unique `{ documentId: 1, versionNumber: 1 }` → sets `version_unique_index` gauge `1` or `0` and logs warning.
13. Only `POST /render` and `GET /health`; all other routes return `404` (`nginx-render-proxy.conf:10-12`).
14. `cap_drop: [ALL]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true`, `tmpfs`, `mem_limit`, `pids_limit`, non-root `user`, `init: true` (`renderer`).
15. Passed as Docker `ARG` → `ENV` during `npm run build` (`CI=true INLINE_RUNTIME_CHUNK=false`) and read by `node scripts/gen-csp.js > ode-csp.inc`.
16. `production.js` flags placeholder `JWT_SECRET`, prints `"Refusing to start in production: ..."` to stderr, and `backend/src/server.js:255` exits with code `1`.
17. Rooms aren't flushed (unacknowledged edits wait for client reconnect `sync()`, though acknowledged edits are already in `CollabUpdate`), and held Redis locks stay until `15 s` TTL expires.
18. `PUBLIC_API_ORIGIN` is compiled into the static JS bundle at Docker image build time (`frontend/Dockerfile:9-16`), requiring `--build`.
19. `lb` bridges public `:8080/:8081` to `frontend` and `backend1/2` on `default` net; `mongo` & `redis` stay on `default`; `render-proxy` bridges `default` to `render` (`internal: true`, `gateway_mode_ipv4=isolated`), keeping `renderer` completely isolated.
20. `/ready` flips `503` so LB drains, `io.disconnectSockets` prompts clients to reconnect to `backend2` (~0.4 s), `flushAll()` + `drain()` commit memory and release leases cleanly.

## Answer Key — Chapter 05
1. `backend/src/models/`, `backend/src/routes/`, `backend/src/services/`.
2. `components/` are domain-specific editor/workspace UI (`SidePanel`, `HistoryPanel`); `components/ui/` are reusable generic ARIA primitives (`Dialog`, `Menu`, `Toast`, `Avatar`).
3. `frontend/scripts/gen-csp.js`.
4. Audits/fixes legacy duplicate `versionNumber` rows and creates the unique `(documentId, versionNumber)` index (plus `--rollback`).
5. `qa/` (`qa/browser-*.js`, etc.).
6. Without `ref: "User"`, real Mongoose `.populate()` returns raw `ObjectId`s instead of user objects (showing `"Unknown user"`), a bug `fakeModels.js` hid.
7. Legacy in-memory presence map; superseded by cluster-wide `io.in(documentId).fetchSockets()` so presence works across instances.
8. Keeps pure CRDT, OT, anchor, highlight, and fetch logic testable in Jest without mounting React or Quill DOM.
9. React re-renders overwrite Quill's dynamically constructed `.ql-picker` DOM inside `toolbarRef`, breaking formatting controls.
10. Works both inside the isolated `renderer` container (where `pdfRenderCore.js` is copied next to `renderer/server.js`) and directly from `renderer/` in local dev/unit tests.
11. `userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }` at `Comment.js:42`.
12. `clientAddress.js` (trusted proxy IP), `logger.js` (JSON-lines + secret scrubbing), `metrics.js` (in-process counters/Prometheus), `tokenBucket.js` ($O(1)$ rate bucket).
13. `reload`, `remove`, `rename`, `setStar`, `duplicate`.
14. Exports `snapshotStored`; used by tests/tooling (`collabService` snapshots directly).
15. `cluster.js`, `fakeModels.js`, `freeze-hook.js`, `harness.js`, `redisSentinel.js`, `replset.js`.
16. `frontend/src/TextEditor.js` (statusbar lines 1173–1190 & `counts` effect lines 642–666) and `TextEditor.module.css`.
17. `backend/src/models/Document.js`, `backend/src/routes/documentRoutes.js`, `backend/src/server.js` (rate limiter), plus tests in `backend/test/`.
18. `Document.js` (`owner` & `collaborators.userId` `ref: "User"`) and `shareRoutes.js:28-29` `.populate(...)`.
19. Routes/sockets validate input, enforce middleware/rate-limits, and emit events; services hold pure domain/lock/CRDT rules reusable across HTTP and WS; models define schemas/indexes.
20. Missing `ref: "User"` on `Comment.replies.userId`: `fakeModels.js:96` manually matched `userView(c.userId)`, passing unit tests while real MongoDB returned raw IDs (`FINAL_PRODUCT_AUDIT.md` §2 #2).

## Answer Key — Chapter 06
1. `<TextEditor key={id} />` forces React to unmount/remount on `:id` changes.
2. Module-scoped variable `liveToken` in `frontend/src/lib/api.js:14`.
3. `EditorStatus` (`frontend/src/components/EditorStatus.js`).
4. CSS Custom Highlight API (`CSS.highlights` in `frontend/src/lib/rangeHighlight.js`).
5. Sets `state = "blocked"` and renders an actionable alert telling the user to disable AdBlocker/Shields or add `window.location.origin` to Google Cloud Console.
6. So refreshing `liveToken` every 12 minutes keeps `token` React state stable and avoids tearing down/reconnecting `TextEditor`'s Socket.IO effect!
7. Captures `pristineToolbar` HTML before `new Quill()`, starts disabled, and on cleanup runs `finalFlush`, clears `container.innerHTML` & `ql-*` classes, and restores `pristineToolbar`.
8. State drives UI re-renders; refs give long-lived socket/Quill callbacks and `beforeunload` immediate synchronous truth without re-creating effects.
9. Intercepts `Tab`/`Shift+Tab` in capture phase across `FOCUSABLE` elements inside `ref.current`, saves `opener = document.activeElement`, and calls `opener.focus()` on cleanup.
10. `PAGE_HEIGHT = 1056` and `GAP = 32` (`TextEditor.js:677-678`, under comment `"A4-style page rhythm"` at `line 668`; `1056 px` matches 11" height at 96 dpi) align with `editor.css` page background tiling; below `880 px` width (`PAGES_MIN_WIDTH` at `TextEditor.js:61`), `effectiveLayout` switches automatically to `"flow"`.
11. `Math.max(5000, ((data.expiresIn || 900) * 0.8) * 1000)`; `navigator.locks.request("ode-refresh", fn)`.
12. `if (res.status === 401 && !retried && refresher && (await refresher())) return apiOnce(..., { ..., retried: true })`.
13. `commentsLive` memo lags up to `250 ms` (`anchorTick` throttle), so `focusComment` resolves synchronously to avoid jumping to stale text after a remote edit.
14. A concurrent `resolve` finishing while the delete confirmation is open previously cleared `confirmingDelete` unexpectedly (`SidePanel.js:103`).
15. Focuses first enabled `[role^="menuitem"]`, cycles with `ArrowDown`/`ArrowUp` modulo `list.length`, closes+refocuses trigger on `Escape`, closes without refocus on `Tab`.
16. Every 12-minute token refresh unmounts/remounts the socket, drops/rejoins the room, and reloads the document from REST!
17. `onMouseDown={keepFocus}` (`e.preventDefault()`).
18. `document.documentElement.dataset.page = pageTheme` switches CSS custom properties (`--page-bg`, `--page-fg`) purely in CSS.
19. Isolate Quill inside a `mountRef`, wrap static toolbar in `memo(EditorToolbar)`, bridge via `yQuill` origin tags, and clean up DOM/classes deterministically on unmount.
20. Access JWT stays in `liveToken` (RAM only, immune to `localStorage` XSS); `AuthContext` schedules proactive 12 min refresh under `navigator.locks`, and `api.js` transparently retries `401` once via `HttpOnly` cookie rotation.

## Answer Key — Chapter 07
1. A `{ clientID -> nextClock }` summary; `Y.encodeStateAsUpdate(ydoc, remoteSV)` returns only operations missing from `remoteSV`.
2. Empty Yjs updates encode to 2 bytes; skipping `<= 2` avoids an empty `yjs-update` network round-trip.
3. `Document.collabFence`: monotonic counter incremented (`w: "majority"`) on every distributed lock acquisition (`fencing.acquire`).
4. `start` uses `assoc = 0`; `end` uses `assoc = -1`.
5. Canonical recursive key-sorted JSON (`canonical()`) + 32-bit FNV-1a hash (`0x811c9dc5`, prime `0x01000193`) prefixed by string length.
6. `mine = base.diff(draft)`, `theirs = base.diff(current)`, `theirs.transform(mine, true)` shifts `mine`'s positions past `theirs`'s concurrent edits.
7. Claim (`w:1`) verifies fence/epoch before insert without stalling behind majority; Insert adds row under unique `seq`; Commit (`w:"majority"`) proves fence survived until after insert before acking.
8. Non-string embeds occupy 1 index in Quill/`Y.Text` while `toString()` omits them; `\uFFFC` keeps character offsets exact.
9. Checks `prevHash` + `rotatedAt > now - 10s` (`409 retry` benign tab race) vs. older `prevHash` replay (session deleted + `endUserSessions` theft revocation).
10. `compactLocked` inserts the merged row first and deletes old rows only after `assertHolder(..., "compact-commit")`; a crash leaves redundant idempotent Yjs updates.
11. `room.ydoc.on("update", mark)` + checking `!changed && !pending` (`pendingStructs === null && pendingDs === null`), then `assertHolder(..., "ack-duplicate")` and `{ ok: true, relay: false, duplicate: true }`.
12. Filter: `{ _id: documentId, collabFence: lock.fence, restoreCount: epochFilter(epoch) }`; Update: `{ $max: { collabHeadSeq: seq || 0 } }`.
13. Ensures a backend only deletes or extends a lock key still holding *its own* random token, never another process's newly acquired lease.
14. `safeUrl` allows only `https:`, `mailto:`, `data:image/`; `COLOR` whitelists hex, `rgb(...)`, and 3–20 letter color names.
15. Returns `0` if `tokens >= n` (deducting `n`), otherwise `Math.ceil(((n - tokens) / refillPerSec) * 1000)` ms.
16. Typing `"!"` immediately after `"o"` extends the comment anchor (`"hello!"`) instead of staying outside `"hello"`.
17. `diffDeltas` throws `DiffTooLargeError` because `a.length + b.length > 2,000,000`; `versionRoutes.js:116` returns HTTP `413`.
18. `discardDeadEpochRow` sees epoch unchanged and returns `false`, so `keptRow = true`; `collaborationSocket.js:357` relays the valid row to peers while denying ACK to sender (`code: "persist"`).
19. Redis `SET NX PX` can lapse during GC pause or async failover; MongoDB `collabFence` + unique `{documentId, epoch, seq}` enforce linearizable write rejection of stale holders.
20. Live tabs hold Yjs CRDT clocks; closed-tab `localStorage` drafts hold plain JSON Deltas without CRDT metadata, requiring positional OT (`Delta.diff`/`transform`).

## Answer Key — Chapter 08
1. `30 ms` (`BATCH_MS`).
2. `1000 ms` (`COLLAB_MATERIALIZE_MS` default).
3. `POST /auth/nonce`.
4. `"document-restored"`.
5. `if (canEdit && q) await saveNow()` flushes local unsaved edits first (`TextEditor.js:704`).
6. Quill `text-change` → `yQuill` `applyDelta(BINDING)` → `CollabSession` 30 ms batch → `yjs-update` → `collaborationSocket` auth/bucket/ACL → `collabService.applyClientUpdate` (`withLock`, `fencing`, `CollabUpdate.create`) → ACK to sender + `@socket.io/redis-adapter` relay → peer `applyRemote` → `yQuill` `quill.updateContents(..., "api")`.
7. Clears `ode_rt` cookie, increments `User.tokenVersion`, deletes all `Session` docs for `userId`, calls `io.endUserSessions(userId)` across cluster (`session-ended` + disconnect).
8. `_failed` sets `needsPush = true`, schedules `sync()` after `Math.max(500, retryAfterMs)` with `quiet = true` (no red error banner).
9. `resolveComments` searches `indexText` for `c.quote` closest to stored index (`findQuote`), creates a fresh-epoch `RelativePosition`, and persists the upgrade silently (or marks `orphaned: true` if absent).
10. `withDocumentAccess("read")` runs `collab.flush(id)` before loading `req.doc` for `exportRoutes.js`.
11. `collabSession.js:109-158`: pushes to `outbox`, sets `dirty`, `30ms` merge, `inflight++`, `saving`, `timeout(10000).emit`, on failure sets `needsPush=true` and exponential backoff `[2s, 5s, 10s, 30s]`.
12. `documentId === socket.data.documentId`, `bucketsFor(socket).sync.take()`, `getDocumentAccess` (`revoke` if `!role`), update `socket.data.role`.
13. `flushLocked` → read `content`/`restoreCount` → optional `expectedRestoreCount` check → `assertHolder("restore-claim")` → `autoSnapshot("pre-restore")` → `guardedUpdate($inc: { restoreCount: 1 })` → `createVersion(kind: "restore")` → `startEpochLocked`.
14. `POST /`, `POST /:id/reply`, `PATCH /:id/resolve`, `DELETE /:id` (`commentRoutes.js:108,162,180,196`).
15. `renderRemote` sets `redirect: "error"`, timeout `AbortController`, checks `200`, `application/pdf`, `Content-Length` & buffer `<= MAX_PDF`, and `%PDF-` magic header.
16. `GET /documents/:id` passes through `withDocumentAccess("read")`, which executes `collab.flush(id)` (`flushInner` sees `CollabUpdate.seq > collabMaterializedSeq` and materializes immediately).
17. `saveNow()` returns `false`, throwing `"Your latest edits couldn't be saved first. Try again."` and displaying an error toast without creating an incomplete checkpoint.
18. `{ ok: false, code: "upgrade", error: "This version of the app is out of date. Reload the page." }`.
19. `disconnect` → `needsPush=true` + 400 ms `saveDraft` (`baseHash`/`baseContent`/`epoch`) → tab close → reopen `GET /documents/:id` (`collab.flush`) → `classifyDraft` (`stale`/`newer-server`) → `RecoveryDialog` → safety checkpoint → `rebaseDraft` 3-way OT → `q.updateContents(..., "user")` → Yjs sync to server.
20. `withLock` serializes, `flushLocked` saves latest edits, `autoSnapshot("pre-restore")` preserves pre-restore state, `guardedUpdate` atomically bumps `restoreCount` under `collabFence`, `startEpochLocked` drops old `CollabUpdate` rows, `"document-restored"` triggers `session.reset(newEpoch)`.

## Answer Key — Chapter 09
1. Storing access JWTs in `localStorage` exposes them to any XSS script on the origin; keeping `liveToken` in module RAM (`frontend/src/lib/api.js`) means tokens vanish on tab close and cannot be scraped from web storage (`AuthContext.js:14-17`).
2. `restoreCount` (`Document.js:38-41`).
3. `{ documentId: 1, epoch: 1, _id: 1 }` supports ordered replay/compaction queries, while `{ documentId: 1, epoch: 1, seq: 1 }` is `unique: true` with a partial filter on numeric `seq` to enforce single-writer log sequencing (`CollabUpdate.js:26-27`).
4. No—every field on `VersionSchema` has `immutable: true`; versions are insert-only and are only deleted together if the entire parent document is deleted (`Version.js:4-34`).
5. `Comment.resolved` is `Boolean` (`default: false`); `Document.collaborators[].role` enum is `["viewer", "editor", "commenter"]`.
6. In `CollabSession.disconnected()` (`collabSession.js:189-196`), `synced` is reset to `false`, `retryTimer` is cleared, `inflight` is zeroed, and `generation += 1`. Any previously `inflight` or queued `outbox` changes flip `needsPush = true`. Only when `this.needsPush` is `true` does it emit `this._state("dirty")`; when `needsPush` is `false`, `_state()` is not re-emitted (so a clean editor keeps its `"saved"` status while offline status displays separately).
7. `collabFence`: durable fencing token incremented (`w: "majority"`) on Redis lease acquisition; `collabHeadSeq`: highest claimed `CollabUpdate.seq` in the current epoch; `collabMaterializedSeq`: highest `seq` already folded into `Document.content`. `flushInner()` checks `CollabUpdate` rows beyond `collabMaterializedSeq` to decide if `Document.content` is behind.
8. `clientView(doc, userId)` destructures out `starredBy` (`starredBy, ...rest`), computes boolean `starred = starredBy.some(id => String(id) === String(userId))`, and omits the raw array so collaborators cannot see who else starred the document (`documentRoutes.js:24-28`).
9. Pre-Phase-B2 / Phase-3 `CollabUpdate` rows did not have a `seq` field (`null`/`undefined`); without `partialFilterExpression: { seq: { $type: "number" } }`, MongoDB's unique index would treat multiple `seq: null` rows in `(documentId, epoch)` as duplicate keys (`CollabUpdate.js:20-27`).
10. `lockContext.js:15-24` uses Node's `AsyncLocalStorage` holding a `Map<docId, lock>` inside `run(documentId, lock, fn)` (storing `{ lost, fence, enforced }`), copying outer entries (`new Map(parent || [])`) so holding lock A does not overwrite or lose fence context while acquiring lock B.
11. The 12 schema fields on `DocumentSchema` (`Document.js:4-59`) are: `title`, `content`, `owner`, `collaborators`, `version`, `restoreCount`, `collabMaterializedSeq`, `collabFence`, `collabHeadSeq`, `starredBy`, `snippet`, `wordCount` (plus `createdAt`/`updatedAt` from `{ timestamps: true }`).
12. `expiresAt` (`index: { expires: 0 }`) is the sliding idle TTL (7 days by default) enforced by MongoDB TTL background deletion, while `absoluteExpiresAt` (30 days by default) caps total session lifetime even with continuous refreshes (`Session.js:13-14`, `sessions.js`).
13. Every user data field (`documentId`, `content`, `editedBy`, `versionNumber`, `kind`, `name`, `restoredFrom`, `originalVersionNumber`, `wordCount`, `charCount`) is `immutable: true`; `originalVersionNumber` records the old pre-renumber `versionNumber` written by `scripts/migrate-version-index.js` so `--rollback` can reverse renumbering losslessly (`Version.js:13-33`).
14. Constructor properties (`collabSession.js:27-52`, `68`, `95-103`): `socket`, `documentId`, `h` (handlers), `epoch`, `role`, `synced`, `inflight`, `needsPush`, `outbox`, `batchTimer`, `retryTimer`, `retryIndex`, `idleWaiters`, `destroyed`, `firstSyncDone`, `generation`, `antiEntropyMs`, `resyncTimer`, `_newDoc()` sets `ydoc` and `_onLocal`, and `aeTimer` (`line 68`) when `antiEntropyMs > 0` (`ytext` and `canEdit` are getters at `lines 84-89`; `blocked` is assigned during `start()`/`_send()`).
15. `flushInner()` (`collabService.js:328-344`) queries the latest `CollabUpdate` (`seq` or `_id`) for `(docId, epoch)` and compares against `doc.collabMaterializedSeq` (or presence of rows above materialized state); if newer rows exist, `behind` is true and it folds them under lock into `Document.content`.
16. With `saveState === "saved"` and Wi-Fi lost (`conn !== "online"`), `EditorStatus.js:16-20` displays `"Offline"` (warn tone); once they type 3 words (`needsPush = true` → `saveState === "dirty"`), it displays `"Offline · changes kept"` with tooltip `"Not connected to the server. Edits are kept here and merge automatically when you reconnect."` (`EditorStatus.js:18-20`).
17. No—`partialFilterExpression: { seq: { $type: "number" } }` excludes documents where `seq` is missing or non-numeric, so multiple legacy `seq`-less rows in the same `(documentId, epoch)` are permitted (`CollabUpdate.js:27`).
18. A delayed pre-restore ACK from the old epoch would decrement `inflight` or clear `needsPush`/`dirty` on the new epoch's `CollabSession`, potentially hiding unpushed post-restore edits or confusing state transitions; `generation` gating discards stale callbacks (`collabSession.js`).
19. Transitions: initial load → `Joining` (`join-document`); `yjs-sync` received → `Syncing`/`Saved`; local `Y.Text` mutation → `Dirty` (30 ms outbox timer); send `yjs-update` → `Saving` (`inflight > 0`); `{ ok: true }` ACK when `outbox.length === 0 && !needsPush` → `Saved`; ACK timeout/error → `Error/Retry` (backoff `[2s,5s,10s,30s]`); socket disconnect → `Offline`; `code: "stale"` → `Blocked: Stale`; `code: "forbidden"` → `Blocked: Forbidden`.
20. Browser RAM (`Y.Doc` + `liveToken`) holds active state, `localStorage` persists durable crash-recoverable JSON drafts (`drafts.js`), Backend RAM holds reconstructible Yjs caches + rate buckets + `AsyncLocalStorage` lock context, and MongoDB (`w: "majority"`, `journal: true`) holds the source-of-truth `CollabUpdate` log, `Document.content`, `Version`, and `Session` collections. Crash of either browser or backend loses nothing already acknowledged.

## Answer Key — Chapter 10
1. `30 ms` (`BATCH_MS` in `collabSession.js`).
2. `100` updates (`COLLAB_COMPACT_EVERY` default in `collabService.js`).
3. Document bodies (`content`) can be megabytes (especially with base64 images); the dashboard only renders `title`, `snippet`, `wordCount`, `updatedAt`, and `starred`, so `.select("-content")` avoids transferring huge BSON payloads (`documentRoutes.js:45`).
4. `/static/` sets `expires 1y;` and `add_header Cache-Control "public, immutable";` (`frontend/nginx.conf:15,17`), whereas `/index.html` and `/` set `add_header Cache-Control "no-cache";` (`lines 22,25`) so browsers always revalidate the HTML entrypoint to pick up newly hashed JS/CSS bundles.
5. `PDF_CONCURRENCY = 2`, `PDF_QUEUE = 6` (`pdfRenderCore.js`).
6. Previously, `GET /documents` called `collab.flushAll()`, flushing *every* active collaboration room across all users (even documents the requester couldn't access), turning one dashboard load into `O(all active rooms)` locked writes; `collab.flushFor(ids)` scopes flushing strictly to the caller's visible documents (`documentRoutes.js:39-42`, `collabService.js:351-365`).
7. The per-process `local` Promise Map queues same-process concurrent callers cleanly in memory before hitting Redis, avoiding futile `SET NX PX` spin/contention storms from coroutines inside the same Node worker (`coordination.js`).
8. `CSS.highlights` + `Range` paints search highlights in the browser's CSS layer without mutating the DOM or emitting Quill formatting Deltas, avoiding re-layout cascades, undo-stack pollution, and spurious Yjs sync broadcasts (`rangeHighlight.js`).
9. `MAX_HASH_LENGTH = 500000` and `MAX_BASE_LENGTH = 200000` (`TextEditor.js:56-62`); above `MAX_HASH_LENGTH` (`500k`), dirty/ack content hashing is skipped; above `MAX_BASE_LENGTH` (`200k`), `ackedContentRef` skips keeping a full in-memory baseline Delta copy for 3-way OT base capture to bound RAM.
10. `genLagMs` (`backend/load/lib.js:80-81`) measures the **load generator's** own event-loop timer delay (`lagMonitor`), proving latency spikes aren't an artifact of a saturated test driver (backend server event-loop delay is logged separately by `eld-hook.js`).
11. `TextEditor.js:56-62` defines size/timing constants including `MAX_IMAGE_BYTES` (`2.5 * 1024 * 1024`), `DRAFT_THROTTLE_MS` (`400`), `MAX_HASH_LENGTH` (`500000`), `MAX_BASE_LENGTH` (`200000`), and `PAGES_MIN_WIDTH` (`880`), while pagination constants `PAGE_HEIGHT = 1056` and `GAP = 32` live inside the page-layout effect at `TextEditor.js:677-678` (below `"A4-style page rhythm"` comment at `line 668`).
12. `flushAll()` iterates all active document rooms known to the server instance, whereas `flushFor(ids)` iterates only the supplied array of document IDs (`collabService.js:351-365`).
13. With `running = 2` (`MAX()`) and `waiting.length = 6` (`QUEUE()`), the 9th concurrent caller hits `if (waiting.length >= QUEUE())` inside `acquire()` (`pdfRenderCore.js:35-39`) and rejects with an `Error("PDF renderer busy")` carrying `{ code: "BUSY" }`, which `exportRoutes.js:42-44` maps to HTTP `503` with `Retry-After: 5`.
14. `backend/load/eld-hook.js` (`node --require` preload) uses `node:perf_hooks`'s `monitorEventLoopDelay({ resolution: 10 })` and logs `{ t, p50, p99, max }` in ms every `10 s` to `$ODE_ELD_FILE.<pid>`.
15. `deploy/nginx-lb.conf` configures `keepalive` on the `upstream` block so Nginx reuses persistent TCP connections to `backend1`/`backend2` instead of paying per-request TCP setup/TIME_WAIT overhead.
16. With `PDF_CONCURRENCY=2` and `PDF_QUEUE=6`, `2` begin rendering immediately (`running`), `6` queue in `waiting`, and the remaining `12` immediately fail inside `acquire()` (`{ code: "BUSY" }`), returning HTTP `503` with `Retry-After: 5` (`exportRoutes.js:42-44`).
17. `600,000` exceeds both `MAX_HASH_LENGTH` (`500,000`) and `MAX_BASE_LENGTH` (`200,000`), so `markAcked()` skips computing/storing `ackedHashRef` and `ackedContentRef`, saving CPU/RAM while gracefully disabling large-doc 3-way OT base comparison.
18. `EditorToolbar` is wrapped in `React.memo` and receives stable/no changing props on `typing` state updates, isolating Quill's native toolbar DOM nodes from React reconciliation overhead.
19. Client 30 ms Yjs batching (`CollabSession`), server append-only small binary `CollabUpdate` writes + 1000 ms lazy materialization + `100`-row compaction (`collabService`), `.select("-content")` + caller-scoped `flushFor(ids)` on `GET /documents`, CSS Custom Highlights (`rangeHighlight.js`), and immutable `/static/` caching in `nginx.conf`.
20. Replace base64 inline `{ insert: { image: "data:..." } }` with authenticated/content-addressed object storage keys (e.g., S3/MinIO) referenced by safe IDs/internal URLs; `deltaConverters.js` / `pdfService.js` can fetch approved local assets exclusively through a strict server-side allowlist or embed trusted cached blobs directly into the HTML payload before shipping to `ode-renderer`, keeping `ode-renderer` completely offline (`internal: true`, `gateway_mode_ipv4=isolated`, HTTP(S) blocked).

## Answer Key — Chapter 11
1. Backend uses Node's built-in test runner (`node --test`); Frontend uses Jest + React Testing Library via `react-scripts test`.
2. `backend/test/helpers/fakeModels.js` installs in-memory stand-ins for Mongoose models (`User`, `Document`, `Version`, `Comment`, `CollabUpdate`, `Session`, `AuthNonce`) so unit tests run without `mongod`.
3. `18` integration test files (`FINAL_PRODUCT_AUDIT.md` §4 enumerates all 18: `cluster`, `commentAnchors`, `commentThreads`, `coordination`, `disasterRecovery`, `fencing`, `googleAuth`, `listFlush`, `mongo`, `observability`, `ownershipTransfer`, `relayRecovery`, `replset`, `sentinelClientSupervisor`, `sentinelFailover`, `sentinelPremise`, `sessions`, `versionIndex`).
4. `.github/workflows/ci.yml` treats any skipped integration test (`skipped > 0` / `--test-skip` check) as a CI failure rather than silently green.
5. Playwright (`qa/browser-smoke*.js`, `qa/browser-comments.js`, `qa/google-real-verify.js`).
6. `fakeModels.js` stores JS objects in arrays and stubs `populate`/queries in memory—it neither enforces schema `ref` metadata on real BSON ObjectIds nor executes MongoDB partial unique indexes (proven by the `FINAL_PRODUCT_AUDIT.md` §2 Bug #2 where missing `ref: "User"` on `Comment.replies.userId` passed all `fakeModels` tests and failed only on real `mongod`).
7. `freeze-hook.js` (`ODE_FREEZE=1`) watches a freeze flag file inside locked sections and sends `SIGSTOP` to pause the Node worker deterministically while holding a Redis lease/lock, enabling `fencing.test.js` and `failures.js` Scenario 2 to simulate GC/process freezes before issuing `SIGKILL` or waking up stale writers.
8. `qa/stack-smoke.js:3,48-59` routes every WebSocket strictly through the Nginx load balancer (`STACK_API`), polls `/metrics` (`socket_connections_total`) on `backend1` and `backend2` before and after connecting to detect which backend handled the connection, and disconnects/retries until sockets land on the target instance (`0` vs `1`).
9. `poppler-utils` (`pdftoppm`/`pdftotext`) lets integration/export tests inspect generated PDF binaries for text correctness and visual rendering without needing interactive manual inspection.
10. It verifies Redis `ode:lock:*` keys expire cleanly (or do not permanently wedge documents) after `docker compose stop backend1` kills an instance mid-session.
11. The 4 CI jobs in `.github/workflows/ci.yml` are: `backend` (unit tests + converters + PDF tools), `frontend` (`react-scripts test` + `CI=true npm run build` failing on ESLint warnings), `integration` (real `mongod` + `redis-server`, failing on any failure or skipped integration file), and `images` (Docker Compose multi-container smoke + container shutdown/lock cleanup assertions).
12. `mongo.test.js:1-26` checks `process.env.MONGO_TEST_URI` or `process.env.MONGOD_BIN`; if neither is set locally, it skips with `{ skip: ... }` rather than failing, whereas CI provides `MONGOD_BIN` and forbids skips.
13. The 6 test cases in `frontend/src/__tests__/auth.test.js` are: (1) cookie session refresh on load stores nothing in `localStorage`, (2) legacy `ode_auth` token migration exchanges once and clears `localStorage`, (3) `401` signs out cleanly without retry storm, (4) `409` from multi-tab race retries once and succeeds, (5) sign out calls `/auth/logout` with `credentials: "include"`, `X-ODE-CSRF: "1"`, and clears `liveToken`, (6) `api()` triggers one refresh + retry on `401` and surfaces a second `401`.
14. `backend/load/failures.js:19-65` defines 12 fault scenarios (`sc(1)..sc(12)`): (1) `SIGKILL` one backend, (2) freeze backend holding lock then `SIGKILL`, (3) kill Redis primary (Sentinel promotion), (4) stop all Sentinels for 10s, (5) Sentinels down + Redis primary killed recovering after 5s, (6) restart Redis replicas one by one, (7) `stepDown` MongoDB primary, (8) `SIGKILL` MongoDB primary, (9) disconnect all clients mid-edit, (10) rolling `SIGTERM` restart of all backends, (11) full cluster outage + recovery, (12) Sentinels down + Redis primary killed recovering after 14s (>10x `down-after`, fail-closed until old primary restarts).
15. `FINAL_PRODUCT_AUDIT.md` §4–6 verifies all 124 backend unit tests, 61 frontend unit tests, 18 integration suites, and browser smokes against local binaries, while explicitly marking real Google OAuth (`BLOCKED`), Dockerfiles/official Docker images, container HA topology, `iptables` partitions, TLS, Trivy scans, containerized `ode-renderer`, and ARM64 vs x86_64 builds as `UNTESTED`.
16. You must add/run a real-DB test in `backend/test/integration/` (and verify the Mongoose schema adds `ref: "User"` on `resolvedBy`), because `fakeModels.js` does not replicate real Mongoose `populate()` failure when `ref` is omitted.
17. Look at `backend/package.json` `"scripts"`: `"test"` runs `node --test test/*.test.js` (top-level unit tests only); integration tests run separately via `"test:integration"` (`node --test test/integration/*.test.js`), so `npm test` alone never executes `test/integration/*.test.js`.
18. Yjs / `lib0` throws when generating random client IDs or web-crypto values in JSDOM (`globalThis.crypto.getRandomValues` missing without `setupTests.js`).
19. Layer 1: Jest + JSDOM + `FakeQuill` (`frontend/src/__tests__/`); Layer 2: Node unit tests + `fakeModels` (`backend/test/*.test.js`); Layer 3: Real `mongod` + `redis-server` + Sentinel + replica-set integration tests (`backend/test/integration/*.test.js`); Layer 4: Multi-instance/Playwright E2E smokes (`qa/browser-smoke*.js`, `qa/browser-comments.js`, `qa/stack-smoke.js`); Layer 5: Live-load soak & fault-injection chaos (`backend/load/loadtest.js`, `backend/load/failures.js`).
20. Use OS signal pausing (`ODE_FREEZE=1` / `SIGSTOP` via `freeze-hook.js` right inside the critical locked section) so the test waits deterministically for proc state `"T"` while the Redis lease expires (`TTL`) and a second worker takes over, then resumes (`SIGCONT`) or kills the frozen worker—eliminating flaky `sleep()` races.

## Answer Key — Chapter 12
1. `900 seconds` (15 minutes) by default (`ACCESS_TOKEN_SECONDS = 900` in `backend/src/services/sessions.js`).
2. To train structured delivery at three depths: 30s elevator summary, 2-minute architecture overview, and 5-minute deep system walkthrough covering every technical layer.
3. Using `crypto.timingSafeEqual` over equal-length Buffers (`backend/src/server.js:66,118`) so invalid guesses cannot leak prefix matches via response timing.
4. `authRoutes.js:35` fails closed—returning HTTP `503` (`{ message: "Google sign-in is not configured" }`) without verifying tokens or minting sessions rather than accepting unverified Google payloads.
5. To prevent the browser from sending the app's URL (`Referer` header, which includes document IDs like `/documents/:id`) to Google's CDN (`lh3.googleusercontent.com`) when fetching profile pictures (`Avatar.js`).
6. `/nonce`, `/google`, and `/refresh` return fresh nonces, access tokens, and cookie rotations; `Cache-Control: no-store` ensures browsers and intermediary proxies never cache credentials or one-time nonces.
7. Leaving a `600 ms` grace before `socket.disconnect()` allows in-flight `yjs-update` ACKs or final save flushes queued during React unmount/navigation to finish cleanly rather than aborting mid-flight (`TextEditor.js`).
8. `PATCH /documents/:id/share/:userId` (`shareRoutes.js:106,117-127`, also called by `ShareModal.js:80`) accepts `"viewer" | "commenter" | "editor" | "owner"` strictly for an **existing collaborator** (`doc.collaborators` must already contain `userId`, else `404`), whereas `POST /documents/:id/transfer-ownership` (`shareRoutes.js:139-167`) works for **any existing registered `User` ("a collaborator or not")**; both invoke `ownership.js`'s atomic `transferOwnership()` aggregation swap.
9. Passing a callback `auth: (cb) => cb({ token: getLiveToken() || token })` guarantees that every automatic Socket.IO reconnect fetches the newest in-memory refreshed access JWT instead of replaying an expired token from initial mount (`TextEditor.js`).
10. Google Identity Services (GSI) One Tap / OAuth popups communicate back to the opener window via `window.postMessage`; `Cross-Origin-Opener-Policy: same-origin` breaks that opener relationship, whereas `same-origin-allow-popups` isolates unrelated cross-origin windows while letting the Google popup return credentials (`security-headers.inc`).
11. `authRoutes.js:31-46`: verifies `process.env.GOOGLE_CLIENT_ID` is configured before instantiating/verifying with `OAuth2Client.verifyIdToken`, failing closed if unset.
12. `backend/src/services/ownership.js` uses a MongoDB update pipeline on `Document.findOneAndUpdate` to atomically verify `owner` + collaborator existence, promote the target collaborator to `owner`, remove them from `collaborators`, and push the old owner into `collaborators` as `"editor"`.
13. Socket.IO retries ordinary transport drops itself, but does not reconnect when closed by the server (`io server disconnect`) or refused mid-connect when `socket.active` is false (e.g., middleware errors or connect rate limiting); `retryLater()` (`TextEditor.js:458-487`) retries those with bounded `1s..5s` backoff.
14. Looking at `shareRoutes.js:139-167`, `POST /:id/transfer-ownership` checks only `User.findById(target)` (`line 156`, explicit comment at `line 139`: *"The recipient must be an existing user (a collaborator or not)"*) and invokes `transferOwnership()`, so **yes**, any existing registered user—even one not yet in `doc.collaborators`—can receive ownership via this endpoint (unlike `PATCH /:id/share/:userId` which requires an existing collaborator at `lines 117-118`).
15. `logger.js:9` matches `/token|password|secret|authorization|cookie|content|data|update|delta|ops|text|credential|email/i`, and `clean()` (`line 18`) skips (`continue`) any matching key so secrets, credentials, emails, and document contents are never written to JSON logs.
16. Layer 1: `POST /auth/logout` deletes all `Session` rows (or active session) in MongoDB and clears the `ode_rt` cookie; Layer 2: `User.tokenVersion` is incremented so existing `auth.js` checks reject live access tokens immediately (`version !== user.tokenVersion`); Layer 3: `io.endUserSessions(userId)` fans out across cluster instances via Redis adapter to emit `"session-ended"` and disconnect active sockets at once.
17. `SKIP`/`OFFSET` scans `O(N)` skipped rows (slow on deep history) and shifts page boundaries whenever new auto-snapshots arrive concurrently; keyset pagination (`versionNumber < before` with `.sort({ versionNumber: -1 }).limit(limit)`) uses the unique `{ documentId: 1, versionNumber: 1 }` B-tree index in `O(log N)` time with stable cursor boundaries (`versionRoutes.js`).
18. `sessions.js:54-61` compares the presented cookie's SHA-256 against `prevHash` (`rotatedAt` past the `10 s` `REFRESH_GRACE_MS` multi-tab window); matching `prevHash` triggers theft detection, deleting the entire `Session` document immediately so neither attacker nor legitimate session retains a valid refresh cookie (`authRoutes.js:118` + user forces re-login).
19. A complete 2-minute pitch hits: (1) Yjs `Y.Text` + 53-line `yQuill` CRDT bridge with `30 ms` client batching; (2) append-only majority-written `CollabUpdate` log + `1000 ms` materialized `Document.content` + synchronous `flush` before reads/exports; (3) 3-layer `coordination.withLock` (local queue → Redis `SET NX PX` fail-closed → MongoDB `collabFence` + unique `{documentId, epoch, seq}`); (4) `restoreCount` epochs separating clean post-restore timelines from offline clients (which recover via 3-way OT over `localStorage` drafts); (5) XSS-resistant in-memory JWT + rotating `HttpOnly` refresh cookies with theft detection, plus network-isolated `ode-renderer` container for SSRF-safe PDF export.
20. `withLock(documentId)` serializes every `applyClientUpdate` write on one document across Redis + MongoDB (`~3–5` round trips per write), bounding throughput to `1 / lock_hold_ms` updates/sec regardless of worker count. A v2 redesign could shard document editing rooms to a sticky single-writer room owner (consistent-hashing + epoch lease held in RAM without per-batch Redis re-acquisition) performing group commit—batching 50–100 incoming client Yjs updates into one `Y.mergeUpdates` row written under a long-lived lease + monotonically cached `collabFence` token.

## Answer Key — Chapter 13
1. The backend API already listens on `:3000`, so Create React App (`npm start`) must bind `:3001` (`PORT=3001 npm start`) to avoid an `EADDRINUSE` conflict and match `CLIENT_ORIGIN=http://localhost:3001`.
2. In `docker-compose.yml` (`lb`), Nginx serves the SPA on `:8080` and load-balances backend routes (`/documents/`, `/auth/`, `/comments/`, `/export/`, `/socket.io/` — no `/api` prefix) on `:8081`.
3. `--apply` builds the `{ documentId: 1, versionNumber: 1 }` unique index on `versions` when no duplicates exist (failing with exit `2` if duplicates exist), whereas `--apply --renumber` first resolves duplicate `versionNumber`s deterministically, logs changes to `versionmigrationlog`, and then creates the unique index (`migrate-version-index.js:133`).
4. MongoDB replica sets enforcing `keyFile` internal authentication refuse startup if keyfile permissions allow group/world read access (`chmod 400` required; `docker-compose.ha.yml`).
5. During graceful shutdown (`state.shuttingDown === true` at `backend/src/server.js:68,103,217`), `GET /ready` immediately returns `503` so load balancers stop routing new traffic before sockets drain.
6. In `RUNBOOKS.md` §4, if Sentinels are down longer than `down-after-milliseconds` × safety or restarted after >10s while the master is gone (`failures.js` Scenario 12), Sentinel sees zero reachable replicas synced recently and aborts failover (`-failover-abort-no-good-slave`). ODE stays safely fail-closed until an operator restarts the old primary (or fixes replication) so stale replicas aren't promoted with lost locks.
7. Two simultaneous Redis restarts break Sentinel/quorum majority (`>= 2` of 3) or lose an un-replicated lease primary before replicas catch up; rolling one replica at a time preserves quorum (`RUNBOOKS.md` §2).
8. `--oplog` captures concurrent writes during `mongodump` so `mongorestore` produces a consistent point-in-time snapshot; Redis holds only ephemeral advisory locks and Socket.IO pub/sub adapters (no durable document state), so Redis does not need backup (`RUNBOOKS.md` §7).
9. `renumber()` (`migrate-version-index.js:68-96`) reassigns strictly increasing `versionNumber`s to collided later rows, stores `originalVersionNumber`, and records before/after mappings in `versionmigrationlog` without mutating `content`; `--rollback` reads `versionmigrationlog` to restore original numbers and drop the unique index.
10. `SHUTDOWN_TIMEOUT_MS` gives Express HTTP connections and active `withLock` writes up to `15 s` to drain before force-exiting; `stop_grace_period: 20s` adds a `5 s` buffer so Docker does not send `SIGKILL` prematurely before Node finishes draining (`docker-compose.yml`).
11. `migrate-version-index.js:68-96` groups collisions via aggregation, updates duplicate `versionNumber` rows while setting `originalVersionNumber`, and inserts audit entries into `versionmigrationlog`.
12. `docker-compose.ha.yml` provisions 3 MongoDB replica members (`mongo1`, `mongo2`, `mongo3` in `rs0`), 3 Redis instances (`redis1`, `redis2`, `redis3`), 3 Redis Sentinels (`sentinel1`, `sentinel2`, `sentinel3`), plus 2 backend workers (`backend1`, `backend2`), `nginx-lb`, `render-proxy`, `renderer`, and `frontend`.
13. `RUNBOOKS.md` §0 checks: (1) `/health` liveness, (2) `/ready` returning `200` (`mongo: up`, `redis: up`, coordination healthy), (3) MongoDB `rs.status()` showing 1 `PRIMARY` + healthy `SECONDARIES`, (4) Redis Sentinel `SENTINEL masters` / replicas view healthy, (5) `GET /metrics` clean (`collab_fence_lost_total`, `http_5xx_total` stable).
14. `backend/src/config/origins.js` reads `CLIENT_ORIGIN` (comma-separated list, defaulting to `http://localhost:3001` in non-production) and `SOCKET_URL`, parsing allowed origins strictly for CORS and CSRF Origin checks.
15. `deploy/mongo-init.js` creates the least-privilege application account `ode_app` with `readWrite` strictly on the application database (not `root`/`clusterAdmin`).
16. (1) Check `LoginPage.js` fallback UI vs `window.google?.accounts`; (2) Inspect browser DevTools Console/Network for blocked `https://accounts.google.com/gsi/client`; (3) Check browser ad-blockers/Shields/privacy extensions blocking GSI; (4) Check Google Cloud Console Authorized JavaScript Origins match exact origin (`http://localhost:3001` vs `:8080`); (5) Verify `REACT_APP_GOOGLE_CLIENT_ID` and backend `GOOGLE_CLIENT_ID` in `.env` match and are non-empty.
17. The backend's Socket.IO Redis pub/sub subscriber (or coordination/Sentinel connection) lost connectivity or failed initialization, so `backend/src/server.js` fails `/ready` with `503` (`"subscriber-not-ready"`) to prevent Nginx from routing WebSockets to an un-fanned-out worker.
18. `node scripts/migrate-version-index.js --apply --renumber` cleanly resolves the 3 duplicate groups, logs them to `versionmigrationlog`, and builds the unique index.
19. Verify MongoDB replica-set auto-election (`rs.status()`), monitor `/ready` recovery on backends (auto-reconnect once primary is up), note that un-majority-committed ops failed cleanly rather than corrupting state (`w: "majority"`, `readConcern: "majority"`), inspect `/metrics` (`collab_persist_failures_total`, `http_5xx_total`), verify client outbox retries converged, and follow `RUNBOOKS.md` §0 checks once primary stabilizes.
20. MongoDB is the sole source of durable truth (`CollabUpdate`, `Document`, `Version`, `Comment`, `Session`). Redis holds only `@socket.io/redis-adapter` pub/sub channels and short-lived advisory `SET NX PX` locks (`15 s` TTL). When Redis dies or wipes empty, ODE fails closed (`coordination.js` rejects new locked mutations with `503`/fail rather than allowing uncoordinated writes), clients buffer edits in memory/`localStorage`, and once empty Redis returns, backends re-acquire fresh leases and bump `collabFence` monotonically in MongoDB—zero committed edits are ever lost.

## Answer Key — Chapter 14
1. `8` Non-Negotiable Project Invariants (`14-feature-modification-guide.md:7-15`).
2. `frontend/src/components/EditorToolbar.js`, `backend/src/services/deltaConverters.js` (and `exportRoutes.js` for DOCX), plus `frontend/src/lib/rangeHighlight.js` (`INLINE_FORMATS` if highlight-preserved).
3. High-cardinality dynamic IDs in `metrics.js` keys cause unbounded memory growth inside the metrics registry and break Prometheus/JSON aggregation (`metrics.js`).
4. `deltaToPlainText` (`deltaConverters.js:178-182`).
5. Nginx inheritance quirk: any `location` block that defines even one `add_header` drops *all* server-level `add_header` directives, so `include /etc/nginx/ode-security-headers.inc;` must be repeated inside every `location` block that sets headers (`frontend/nginx.conf`).
6. Non-string embeds occupy exactly `1` index position in Quill/`Y.Text`: backend `indexText()` (`collabService.js:450`) uses `"\uFFFC"`, frontend `indexedText()` (`rangeHighlight.js:13`) uses `"\u0000"`, and `useOutline()` (`SidePanel.js:20`) increments `index += 1`. If any of those skips or miscounts the embed, comment anchors, Find/Replace highlights, and outline jump indices drift off by `N` characters.
7. Socket.IO cluster methods (`io.fetchSockets()`) serialize `socket.data` across instances over Redis pub/sub; putting a stateful class instance (`TokenBucket`) inside `socket.data` breaks JSON serialization (`collaborationSocket.js:48-52`).
8. Updating only UI dropdowns leaves API bypasses open, updating only `POST` leaves `PATCH` vulnerable (or vice-versa), failing `collaborationSocket.js` allows unauthorized socket writes, and omitting `CollabSession.canEdit` prevents legitimate editors/prevents read-only lockouts cleanly.
9. Invariant #1 (**Authorize Before Flush/Mutation**): an unauthorized user could trigger expensive distributed locks and MongoDB materialization writes (`collab.flush(id)`) on arbitrary foreign `ObjectId`s (DoS amplification + timing oracle).
10. Local drafts are plain JSON Deltas without CRDT history; blindly overwriting newer server changes destroys collaborator edits—a safety auto/manual server checkpoint plus explicit 3-way OT merge (`RecoveryDialog.js` + `rebaseDraft`) prevents silent data loss.
11. `deltaConverters.js:178-182` exports `deltaToPlainText(delta)` mapping ops to concatenated strings (stripping non-string embeds cleanly).
12. `rangeHighlight.js:66-72` checks `INLINE_FORMATS` so Find & Replace overlays preserve formatting without corrupting content.
13. `collaborationSocket.js:48-52` notes that `buckets` is an in-process `Map<socketId, ...>` specifically so `socket.data` remains pure JSON-serializable for cross-instance `fetchSockets()`.
14. `frontend/nginx.conf` repeats `include ode-security-headers.inc;` (or equivalent path) inside both `/static/` and `/` location blocks.
15. `exportRoutes.js:26-34` uses `withDocumentAccess("read")` (`guard`) before building PDF/DOCX/MD output, ensuring access check + `collab.flush(id)` run first.
16. Violates Invariant #1 (**Authorize Before Flush/Mutation**): any authenticated user can pass arbitrary document IDs to force Redis locks and MongoDB `collab.flush()` materialization on documents they cannot access.
17. If the color/attribute value fails `COLOR` validation or escaping in `deltaConverters.js`, either the highlight is silently stripped from PDF/HTML exports or (if improperly unescaped) opens HTML/CSS injection in `ode-renderer`.
18. `TokenBucket` contains non-JSON-serializable methods/closures, breaking `io.fetchSockets()` across `backend1`/`backend2` during `broadcastPresence()`, causing presence lists to crash or miss remote editors.
19. Follow the Recipes + 8 Invariants checklist: gate every endpoint with `requireAuth` + `withDocumentAccess(need)` (404 for non-members), enforce equivalent checks inside `collaborationSocket.js`, wrap log/epoch writes in `withLock` + `fencing`, validate inputs with explicit allowlists (`400` on unknown roles/formats), and add both `api.test.js`/`roles.test.js` + real-DB `test/integration/` tests.
20. Add a `"txt"` branch in `exportRoutes.js` guarded by `withDocumentAccess("read")` (`Invariant #1` auto-flushes latest edits), call `deltaToPlainText(req.doc.content)` (`deltaConverters.js:178-182`), sanitize filename via `safeFilename(title, "txt")`, return `Content-Type: text/plain; charset=utf-8` + `Content-Disposition: attachment`, wire an Export button via `downloadFile()` in `TextEditor.js`, and add assertions in `backend/test/converters.test.js` + `api.test.js`.

## Answer Key — Chapter 15
1. Why **Yjs CRDT (`Y.Text`) paired with Quill 2 Deltas** was chosen for real-time collaborative editing.
2. `w: "majority"`, `journal: true`, and `readConcernLevel: "majority"` (`db.js:16`).
3. Prevents offline or stale pre-restore clients holding old CRDT histories from resurrecting deleted content or corrupting state after restoring an older revision.
4. Keeping `liveToken` in JS RAM instead of `localStorage` eliminates credential theft via XSS (`AuthContext.js:14-17`).
5. Clients restrict `transports: ["websocket"]` so Nginx can round-robin without sticky sessions (`ip_hash`), though restrictive corporate proxies blocking WebSockets might necessitate revisiting HTTP long-polling.
6. Problem: Redis leases can lapse on failover/GC pauses. Chosen approach: 3-tier `coordination.withLock` (local queue → fail-closed Redis `SET NX PX` → MongoDB `$inc collabFence` + `assertHolder` claim/commit + unique partial `{ documentId, epoch, seq }`). Trade-off: adds extra MongoDB round-trips per locked batch.
7. Chromium rendering untrusted user HTML inside the API container risks RCE/SSRF access to MongoDB/Redis credentials and internal networks; two tiny proxy/renderer containers provide strong defense-in-depth (`internal: true`, `gateway_mode_ipv4=isolated`, read-only rootfs, `cap_drop: ALL`, JS disabled).
8. Consequence: stateless Nginx round-robin load balancing works out of the box without sticky sessions; Reconsideration condition: enterprise environments whose proxies block WebSocket upgrades.
9. `Y.RelativePosition` tracks logical CRDT character IDs across concurrent inserts/deletes rather than fragile integer offsets, while 1-character embed placeholders (`"\uFFFC"` in backend `indexText`/`textStats.js`; `"\u0000"` in frontend `rangeHighlight.js:13` `indexedText`) keep embed widths aligned `1:1` with Quill/`Y.Text`.
10. (1) `productionProblems()` refuses insecure prod boot (`JWT_SECRET`, weak cookie config); (2) `coordination.js` rejects locked operations if Redis is down; (3) `lockContext.js` refuses fenced writes outside `withLock`; (4) `shareRoutes.js:61-67` rejects unknown roles with `400`; (5) `withDocumentAccess` returns `404` on unauthorized docs. (Any 4 valid.)
11. `db.js:13-20` explicitly sets `{ w, journal: true, readConcernLevel: "majority" }` (with `w` defaulting to `"majority"`).
12. `fencing.js:1-20` explains durable fencing tokens (`collabFence`), lease-lapse protection, and monotonic `claim`/`commit` guarantees matching ADR-003.
13. `pdfService.js:1-3` documents delegating HTML rendering to the isolated `ode-renderer` service rather than running Chromium in-process, matching ADR-007.
14. `AuthContext.js:14-17` explains holding short-lived access JWTs only in JS module memory while rotating refresh tokens via `HttpOnly` cookies, matching ADR-006.
15. `shareRoutes.js:61` comment states the fail-closed fix: an unrecognized role previously defaulted to `"editor"`, and now returns `400`.
16. Violates ADR-002: every keystroke would rewrite and overwrite entire `Document.content` JSON objects, causing massive BSON write amplification, dropping concurrent remote edits (last-write-wins corruption), and losing fast incremental delta log recovery.
17. `TLS_TERMINATED=1` (`https` terminated in front of the backend) is mandatory in production whenever `COOKIE_SAMESITE=none`—otherwise `productionProblems()` (`backend/src/config/production.js:14`) fails closed at startup (note `sessions.js:16` automatically sets `Secure` when `SameSite=none` or `NODE_ENV=production`).
18. ADR-003 + ADR-010: without Redis (`REDIS_URL` unset) across 2 backend workers, `@socket.io/redis-adapter` is absent (edits on `backend1` never broadcast to `backend2`) and distributed `coordination` locks aren't shared across processes—causing split-brain stalls/conflicts and dropped cross-worker relays.
19. Strong answers evaluate e.g. ADR-003 (ironclad correctness across Redis failover vs extra Mongo RTTs per batch) and ADR-005 (clean CRDT epoch isolation vs requiring quote-based comment re-anchoring and client reset).
20. Revisit ADR-001 if rich block structures (tables, nested callouts, complex collaborative blocks beyond Quill Delta) outgrow `Y.Text` and favor ProseMirror + `y-prosemirror`; revisit ADR-008 if customers operate behind legacy WebSocket-blocking corporate HTTP proxies requiring fallback polling + sticky Nginx routing.

## Answer Key — Chapter 16
1. **Collaboration Epoch (`restoreCount`)**: Monotonic integer on `Document` incremented on every version restore, isolating `CollabUpdate` rows and client `Y.Doc` instances cleanly across restored timelines.
2. **Materialized View (`Document.content`)**: Cached Quill Delta snapshot stored on `Document` built lazily (`1000 ms`) or synchronously (`flush()`) from `(last materialized state + CollabUpdate rows)` for fast loads and exports.
3. **Tombstone**: Metadata marker retained inside a Yjs `Y.Doc` representing deleted characters so concurrent edits remain causally ordered (`compactLocked` + epochs bound tombstone growth).
4. **SSRF (Server-Side Request Forgery)**: Attack where crafted HTML/image URLs trick the Chromium PDF renderer into fetching internal cluster services or metadata endpoints; prevented via URL sanitization + isolated `ode-renderer`.
5. **Token Bucket**: Rate-limiting algorithm holding `capacity` tokens refilling at `refillPerSec`; blocks bursts exceeding `capacity` cleanly with deterministic retry delay (`tokenBucket.js`).
6. **Claim (`w: 1`) vs Commit (`w: "majority"`)**: `claim` verifies the caller's fence against current primary state quickly (`w: 1`) before writing log rows; `commit` verifies the writer still holds the highest `collabFence` at `w: "majority"` after mutations so deposed primaries cannot silently win (`fencing.js`).
7. **Embed Index Space (`\uFFFC` / `\u0000`)**: Representation mapping every non-text embed (e.g., image) to a single 1-char slot so plain-text indices match Quill/`Y.Text` indices (`EMBED = "\uFFFC"` in backend `textStats.js` & `collabService.js` `indexText`; `"\u0000"` in frontend `rangeHighlight.js:13` `indexedText`).
8. **Refresh Token Theft Detection**: `Session` stores hashes (`refreshHash`, `prevHash`); if an already-rotated `prevHash` is presented past `REFRESH_GRACE_MS` (`10 s`), the server deletes the entire `Session` immediately, locking out both thief and stale session (`sessions.js`).
9. **`AsyncLocalStorage`**: Node async context store carrying `{ docId -> fenceToken }` automatically across awaited calls inside `coordination.withLock`, ensuring downstream fenced writes never miss or forge a token (`lockContext.js`).
10. **Liveness (`/health`) vs Readiness (`/ready`)**: `/health` reports only whether the HTTP process is alive; `/ready` verifies MongoDB connectivity, Redis coordination + Sentinel/subscriber health, and non-shutdown state (`503` removes the node from load-balancer rotation without killing it).
11. `EMBED = "\uFFFC"` in `backend/src/services/textStats.js` and `backend/src/services/collabService.js` (`indexText`).
12. `CSRF` header `"X-ODE-CSRF"` (`"1"`) in `frontend/src/AuthContext.js`; `csrfOk` in `backend/src/services/sessions.js`.
13. `safeFilename` in `backend/src/services/deltaConverters.js` strips unsafe filesystem/header characters, collapses whitespace, defaults empty names, and caps filename length cleanly (`slice` + regex).
14. `TokenBucket` in `backend/src/utils/tokenBucket.js` computes wait milliseconds using `Math.ceil(((cost - this.tokens) / this.refillPerSec) * 1000)` when tokens are insufficient.
15. `err.code === "FENCE_LOST"` in `backend/src/services/fencing.js`; caught in `collabService.js:283,314` (returning `{ ok: false, code: "persist" }` so the client retries safely) and in `versionRoutes.js:145,217` (returning HTTP `409 Conflict`); `collaborationSocket.js` does not branch on `FENCE_LOST` directly.
16. Explain how two backend instances `be1` and `be2` could briefly both think they own Document X if `be1` freezes (GC pause) past Redis's `15 s` lease (`split-brain`). `collabFence` acts like a sequential hotel keycard counter: when `be2` checks in, MongoDB changes the lock to keycard `#8`, so when `be1` wakes up holding keycard `#7`, MongoDB refuses `be1`'s writes immediately.
17. A Yjs state vector is a compact map `{ clientId -> clock }` summarizing only *how much* of each peer's edits a client already has. On join (`yjs-sync`), the peer sends a tiny state vector instead of the whole document, and the recipient replies only with the missing binary updates (`Y.encodeStateAsUpdate(ydoc, stateVector)`).
18. Instead of guessing or continuing dangerously when assumptions fail, fail-closed immediately stops the operation: `production.js` blocks insecure prod startup; `coordination.js` refuses uncoordinated edits when Redis is unreachable; `authRoutes.js` rejects unverified Google login if `GOOGLE_CLIENT_ID` is unset.
19. MongoDB defaults (`w: 1`, `readConcern: "local"`) acknowledge writes after the primary alone writes RAM/disk and return un-replicated primary writes that *can roll back* on sudden primary crash. `w: "majority"`, `journal: true`, `readConcern: "majority"` guarantees both write persistence across a voting quorum's journals and read visibility exclusively of un-rollbackable committed data (`db.js`).
20. DOM-mutation highlights wrap characters in `<span class="hl">` or call Quill `formatText`, altering the DOM, polluting undo stacks, triggering Quill `text-change` observers, and potentially syncing highlight spans to collaborators. `CSS.highlights` registers virtual `StaticRange`/`Range` selections in a CSS Highlight Registry painted purely visually by the browser layout engine (`rangeHighlight.js`).

## Answer Key — Chapter 17
1. Level 1 (Product & User Flows), Level 2 (Technologies), Level 3 (System Architecture), Level 4 (Internal Implementation & Algorithms), Level 5 (Debug & Modify Confidently), Level 6 (Design & Extend Independently), Level 7 (Explain Everything in Technical Interviews).
2. Level 1 (`backend/test/e2e-server.js` local harness).
3. Level 4 (full keystroke trace from `Quill` → `CollabSession` → `collabService` → `MongoDB` → `Redis adapter` → peer `Quill`).
4. Level 5 (Recipe 8: `.txt` export using `deltaToPlainText` + `converters.test.js`).
5. Level 7 (studying Chapter 12's 30s/2m/5m pitches + 160 Q&As).
6. Understanding *why* `Y.Text` speaks Quill Delta directly (only `53` lines in `yQuill.js` instead of thousands of lines of custom AST translation) builds intuition for the CRDT model before tackling distributed locks and compaction internals.
7. Before modifying files cleanly (Level 5), you must understand request lifecycles (Level 3) and state ownership, locking, fencing, epochs, and `\uFFFC` alignment (Level 4) so edits don't violate the 8 Project Invariants.
8. S3/external image uploads, Team/Workspace RBAC, Web Worker diffing for large docs, and Vite build migration.
9. `coordination.js` provides advisory concurrency serialization via Redis; `fencing.js` provides durable correctness if a Redis lease expires during a process freeze or failover—you cannot understand distributed write safety without studying both together.
10. Level 5 combines Chapter 11 (tests/faults), Chapter 13 (`/ready`, logs, runbooks), and Chapter 14 (hands-on Recipe 8 + tests), shifting from passive reading to root-cause diagnosis and safe code changes.
11. Confirmed: `deltaToPlainText` is exported in `backend/src/services/deltaConverters.js:178-182`.
12. `e2e-server.js:18-36` creates `Ada Lovelace` (owner), `Grace Hopper` (editor), and `Alan Turing` (viewer) in `fakeModels`, seeds `"Engineering spec"`, writes `.e2e-session.json` with 1-day JWTs, and exposes `/block`, `/unblock`, `/restart` test controls on `:3002`.
13. `references/feature-to-code-map.md` provides a 13-row lookup table linking every user-facing feature directly to exact frontend files, backend files, and test suites for instant Level 3/4 navigation.
14. `cd backend && node --test test/converters.test.js` (`references/command-reference.md:25`).
15. `MISSING`: Team / workspace workflows (`§1.8`). `UNTESTED`: shipped Docker images, HA container topology, `iptables` partitions, TLS, Trivy scans, containerized `ode-renderer`, and ARM64 vs x86_64 builds (`§6`), plus untested UI paths noted in `§5`.
16. Follow Levels 1–5 over 5 days: Day 1 (Levels 1–2: boot `e2e-server.js`, learn Yjs/Quill/Redis rationale); Day 2 (Level 3: map Express middleware, Socket.IO room lifecycle, `nginx-lb`); Day 3 (Level 4: trace keystroke path, `collabService`, `coordination`, `fencing`); Day 4 (Level 4–5: `sessions`, `commentAnchor`, `drafts`, run unit/integration suites); Day 5 (Level 5: complete Recipe 8 `.txt` export + test under mentor review).
17. Focus on Chapters 04, 07, 08, 14, and 15 (Levels 3–4 + Level 7): memorize the keystroke path, Redis lease vs MongoDB `collabFence`, `restoreCount` epochs, `CollabUpdate` lazy materialization, rotating refresh-cookie theft detection, isolated `ode-renderer`, plus the 30s and 2m pitches in Chapter 12.
18. Build the frontend (`npm run build`), start `node test/e2e-server.js`, sign in via `.e2e-session.json` tokens on `:3001`, hit `http://localhost:3002/block?user=<id>` (or disable network in Chrome DevTools), type edits to create a `localStorage` draft, hit `/unblock` or `/restart` on `:3002`, reload the page, and watch `RecoveryDialog` + 3-way OT merge execute live.
19. Start outside-in (product UX & requirements → tech choices → container boundaries), build a feature-to-code map, trace 2–3 core vertical slices end-to-end (`keystroke`, `auth refresh`, `restore`), identify the non-negotiable invariants and test harness, and validate mental models by making a small tested modification.
20. Require mastery of Invariants #1–#5 (`Authorize Before Flush`, `No ACK Before Majority`, `withLock + fencing`, `Epoch Isolation`, `\uFFFC / \n` alignment), plus requiring both in-memory unit tests (`npm test`) and real-DB tests (`test/integration/`) for any schema `ref`, query, or lock change.

---

# PART 2 — SOURCE CODE NAVIGATION CHALLENGES

Use these 10 guided navigation labs to build muscle memory for tracing every critical ODE flow directly in the repository—without searching blindly.

---

## Navigation Challenge 1: Trace Where a User's Keystroke Enters the Collaboration System

- **Starting File**: `frontend/src/TextEditor.js` (Quill setup & `CollabSession` wiring)
- **Expected Investigation Path**:
  1. `frontend/src/TextEditor.js` (Quill instantiation & `bindQuill(q, session.ytext)` call)
  2. `frontend/src/lib/yQuill.js` (`bindQuill`, `onQuill`, `BINDING`)
  3. `frontend/src/lib/collabSession.js` (`_newDoc`, `_onLocal`, `_local`, `_flushOutbox`, `_send`, `BATCH_MS`)
  4. `backend/src/sockets/collaborationSocket.js` (`socket.on("yjs-update", ...)`)
- **Functions to Locate**: `bindQuill()`, `onQuill()`, `_local()`, `_flushOutbox()`, `_send()`, `Y.mergeUpdates()`
- **Questions to Answer**:
  1. Which argument `source` causes `onQuill` to ignore a `text-change` event?
  2. How does `yQuill` prevent echoing a local keystroke back into `quill.updateContents(..., "api")`?
  3. How long does `_local()` wait in `CollabSession` before merging updates in `_flushOutbox()`, and what happens if `socket.connected === false` during that keystroke?
  4. Under what event name and payload shape does `_send()` emit the batched binary update?
- **Expected Findings**:
  - `onQuill` (`yQuill.js:22-25`) ignores `applying || source === "silent"` and wraps `ytext.applyDelta(delta.ops)` inside `ydoc.transact(..., BINDING)`.
  - `onY` (`yQuill.js:26-34`) checks `if (transaction.origin === BINDING) return`, breaking the feedback loop.
  - `_local` (`collabSession.js:109-119`) pushes updates into `this.outbox` and schedules a `BATCH_MS = 30 ms` timer (`_flushOutbox` merges with `Y.mergeUpdates`), OR sets `this.needsPush = true` immediately if `!this.synced || !this.socket.connected`.
  - `_send()` (`collabSession.js:130-134`) emits `"yjs-update"` with `{ documentId, epoch, update }` under a `10,000 ms` ACK timeout.
- **Common Mistakes**:
  - Assuming React `onChange` state holds keystrokes (React state never touches live keystrokes; Quill + `Y.Doc` do).
  - Missing that `"yjs-update"` emission is skipped entirely when `this.canEdit` is `false` (`viewer`/`commenter`).

---

## Navigation Challenge 2: Trace How an Update Reaches MongoDB

- **Starting File**: `backend/src/sockets/collaborationSocket.js` (`socket.on("yjs-update", ...)`)
- **Expected Investigation Path**:
  1. `backend/src/sockets/collaborationSocket.js` (`yjs-update` handler, `bucketsFor(socket)`, `getDocumentAccess`, `discardDeadEpochRow`, ACK callback vs room broadcast)
  2. `backend/src/services/collabService.js` (`applyClientUpdate`, `loadRoom`, `scheduleMaterialize`, `materialize`, `compactLocked`, `flush`, `flushInner`, `flushLocked`)
  3. `backend/src/models/CollabUpdate.js` & `backend/src/models/Document.js`
  4. `backend/src/config/db.js` (`connectionOptions`)
- **Functions to Locate**: `applyClientUpdate()`, `loadRoom()`, `scheduleMaterialize()`, `materialize()`, `compactLocked()`, `flushInner()`, `connectionOptions()`
- **Questions to Answer**:
  1. What 4 checks run in `collaborationSocket.js` before calling `collab.applyClientUpdate`?
  2. How is `CollabUpdate.seq` computed inside `applyClientUpdate()`, and what write concern persists the row?
  3. What happens on `ACK` vs peer relay if `discardDeadEpochRow()` finds the epoch moved *after* `applyClientUpdate` returned?
  4. How does `Document.content` stay updated if 90 edits happen in 2 seconds?
- **Expected Findings**:
  - Checks: `documentId === socket.data.documentId`, `bucketsFor(socket).update.take()` token bucket, `getDocumentAccess` edit permission, and `update.byteLength <= 8 MB` (`MAX_UPDATE_BYTES`).
  - Inside `withLock(documentId)` (`collabService.js:235`), `applyClientUpdate` takes a `claim` fence check (`durable: false`), allocates `seq = lastSeq + 1`, inserts `CollabUpdate` with `{ w: "majority" }` (`CollabUpdateSchema`), takes a `commit` fence check (`durable: true`), and only *then* ACKs `{ ok: true }`.
  - `scheduleMaterialize()` debounces `materialize()` (`COLLAB_MATERIALIZE_MS = 1000 ms`) to update `Document.content`, `wordCount`, `snippet`, and `collabMaterializedSeq`; `compactLocked()` merges rows when count >= `COLLAB_COMPACT_EVERY = 100`.
  - `discardDeadEpochRow()` deletes an orphaned row only if `restoreCount !== epoch`; if `epoch` didn't move on a later failure, it leaves the durable row (`keptRow = true`) and relays it to peers while letting the sender retry.
- **Common Mistakes**:
  - Thinking `materialize()` runs synchronously on every `"yjs-update"` (it's a `1000 ms` debounce unless REST/export/restore calls `collab.flush(id)`).

---

## Navigation Challenge 3: Find How Redis Participates in Coordination & Cross-Instance Fan-Out

- **Starting File**: `backend/src/server.js` (Redis/Sentinel + Socket.IO adapter startup)
- **Expected Investigation Path**:
  1. `backend/src/server.js` (initializing `coordination`, `@socket.io/redis-adapter`, `/ready` check, shutdown order)
  2. `backend/src/services/coordination.js` (`init`, `resolveConfig`, `connectStandalone`, `connectSentinel`, `supervise`, `withLock`, `withRemote`, `acquireRemote`, `ping`, `drain`)
  3. `backend/src/routes/commentRoutes.js` (`notifyChanged` at `line 28`) & `backend/src/sockets/collaborationSocket.js` (`broadcastPresence`, `endUserSessions`, `revalidateDocument`)
- **Functions to Locate**: `init()`, `resolveConfig()`, `withLock()`, `withRemote()`, `acquireRemote()`, `supervise()`, `safePublisher()`, `drain()`
- **Questions to Answer**:
  1. What two distinct roles does Redis perform in ODE, and how are their Redis clients separated?
  2. What Lua script / command guarantees only the lease owner deletes a lock key when releasing `ode:lock:<docId>`?
  3. What happens when `withLock(docId, fn)` runs while Redis is unreachable?
  4. What happens in `CollabSession` when a backend's Socket.IO Redis subscriber reconnects and emits `"collab-resync"`?
- **Expected Findings**:
  - Role 1: Distributed advisory lease mutexes (`ode:lock:<docId>`, `SET NX PX 15000`, with local acquire retry deadline `LOCK_WAIT_MS = 10000` at `coordination.js:27`) in `coordination.js`. Role 2: `@socket.io/redis-adapter` pub/sub fan-out for room broadcasts (`yjs-update`, `document-restored`, `comments-changed`, `endUserSessions`) across `backend1`/`backend2`.
  - `withRemote()` uses Lua compare-and-delete (`if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`) so an expired holder whose token was overwritten never deletes someone else's lock.
  - When Redis is configured and disconnected, `coordination.js` fails closed (throws / `/ready` returns `503`), refusing uncoordinated writes rather than degrading to unsafe local locks.
  - Reconnecting Socket.IO subscribers broadcast `"collab-resync"`, triggering `CollabSession._onResync` → `_resyncSoon()` → idempotent `sync()` (`stateVector` catch-up) so peers recover any missed at-most-once Redis pub/sub messages.
- **Common Mistakes**:
  - Assuming Redis stores document state or Yjs snapshots (Redis holds zero durable document data).

---

## Navigation Challenge 4: Identify Where Fencing Prevents Stale Writers

- **Starting File**: `backend/src/services/coordination.js` (`withRemote`)
- **Expected Investigation Path**:
  1. `backend/src/services/coordination.js` (`withRemote`, `lockContext.run`)
  2. `backend/src/services/lockContext.js` (`run`, `current`, `setEnforcing`, `isEnforcing`)
  3. `backend/src/services/fencing.js` (`acquire`, `holder`, `fenceFilter`, `assertHolder`, `guardedUpdate`, `FenceLostError`)
  4. `backend/src/models/CollabUpdate.js` (`CollabUpdateSchema.index` on `seq`)
  5. `backend/src/services/collabService.js` (`applyClientUpdate`, `materialize`, `compactLocked`, `startEpochLocked`)
- **Functions to Locate**: `withRemote()`, `lockContext.run()`, `lockContext.current()`, `fencing.acquire()`, `fencing.assertHolder()`, `fencing.guardedUpdate()`
- **Questions to Answer**:
  1. Exactly when does `fencing.acquire(documentId)` run (`$inc collabFence`), and with what write concern?
  2. Why does `lockContext.js` use Node's `AsyncLocalStorage` instead of passing a `fenceToken` parameter into every function?
  3. Compare `assertHolder(..., { durable: false })` vs `{ durable: true }` in `fencing.js:72-84`. Why are both used around `CollabUpdate.create`?
  4. What second independent invariant rejects a stale writer if both workers paused at different times on the same `seq`?
- **Expected Findings**:
  - Immediately after winning the Redis `SET NX PX` lease, `withRemote()` calls `await fencing.acquire(documentId)` (`$inc collabFence`, `w: "majority"`), then executes `fn` inside `lockContext.run(documentId, { enforced: true, fence }, ...)`.
  - `AsyncLocalStorage` prevents accidental callers (or deep helper calls like `flushLocked` / `compactLocked`) from omitting the fence token, failing closed (`FenceLostError`) if `lockContext.isEnforcing()` is true without a lock.
  - `claim` (`durable: false`, `{ w: 1 }`) proves ownership before inserting without stalling writes behind majority ACK, while `commit` (`durable: true`, `w: "majority"`) proves the caller STILL holds the fence *across a majority quorum* before sending `{ ok: true }`.
  - MongoDB's unique partial index `{ documentId: 1, epoch: 1, seq: 1 }` (`CollabUpdate.js:27`) makes it impossible for two competing writers to insert duplicate `seq N`.
- **Common Mistakes**:
  - Believing Redis `SET NX PX` + Lua `DEL` alone prevents split-brain during process `SIGSTOP`/GC pauses.

---

## Navigation Challenge 5: Find How Comments Remain Attached to Text

- **Starting File**: `frontend/src/lib/commentAnchor.js` (`makeAnchor`, `resolveAnchor`, `withLivePositions`)
- **Expected Investigation Path**:
  1. `frontend/src/lib/commentAnchor.js`
  2. `frontend/src/TextEditor.js` (creating a comment & rendering comment highlight ranges)
  3. `frontend/src/components/SidePanel.js` (comment list UI, clicking comment → jumping to range, Resolve/Reopen/Delete)
  4. `backend/src/models/Comment.js` (`position`, `anchor`, `quote`, `resolved`, `replies.userId`)
  5. `backend/src/services/collabService.js` (`indexText`, `anchorForRange`, `findQuote`, `resolveComments`, `EMBED`)
  6. `backend/src/routes/commentRoutes.js` (`POST /`, `PATCH /:id/resolve`, `DELETE /:id`, `notifyChanged`)
- **Functions to Locate**: `makeAnchor()`, `resolveAnchor()`, `withLivePositions()`, `indexText()`, `anchorForRange()`, `findQuote()`, `resolveComments()`
- **Questions to Answer**:
  1. What `assoc` parameters are passed to `Y.createRelativePositionFromTypeIndex` for `start` vs `end`? Why?
  2. What does `indexText(room.ytext)` emit whenever a Delta op is a non-string embed (like `{ image: "..." }`)?
  3. How are existing comments upgraded or marked orphaned after a version restore increments `restoreCount`?
  4. What real-database bug occurred in `Comment.js` prior to `FINAL_PRODUCT_AUDIT.md` fix #2?
- **Expected Findings**:
  - `start` uses `assoc = 0` (sticks to first selected character; typing *before* start doesn't pull anchor left), and `end` uses `assoc = -1` (sticks to last selected character; typing inside extends selection, typing after doesn't).
  - `indexText` (`collabService.js:451`, `EMBED = "\uFFFC"`) emits `"\uFFFC"` (length `1`) per embed object so plain-text indices stay identical to Quill/Y.Text indices.
  - When `c.anchor.epoch !== currentEpoch`, `resolveComments()` searches `indexText` around stored `c.position.index` via `findQuote()`, constructs a fresh `anchor` at the new epoch, and silently updates the comment (or flags it `orphaned` if gone).
  - `Comment.replies[].userId` previously lacked `ref: "User"`, which `fakeModels.js` ignored while real MongoDB returned raw IDs (`"Unknown user"`).
- **Common Mistakes**:
  - Calling `ytext.toString()` to compute string offsets on documents containing images (drops `\uFFFC` embeds, shifting every comment offset left by the number of preceding images).

---

## Navigation Challenge 6: Trace How Version Restoration Works

- **Starting File**: `frontend/src/components/HistoryPanel.js` & `VersionViewer.js`
- **Expected Investigation Path**:
  1. `frontend/src/components/HistoryPanel.js` / `VersionViewer.js` → `frontend/src/TextEditor.js` (restore handler & `"document-restored"` socket listener)
  2. `backend/src/routes/versionRoutes.js` (`POST /:id/versions/:n/restore`)
  3. `backend/src/services/collabService.js` (`flushLocked`, `startEpochLocked`)
  4. `backend/src/services/versionService.js` (pre-restore `auto` + `restore` version creation)
  5. `backend/src/services/fencing.js` (`assertHolder`, `guardedUpdate`)
  6. `frontend/src/lib/collabSession.js` (`reset`, `generation`)
- **Functions to Locate**: `flushLocked()`, `startEpochLocked()`, `assertHolder()`, `guardedUpdate()`, `CollabSession.reset()`
- **Questions to Answer**:
  1. What 5 ordered steps run inside `coordination.withLock(docId)` during `POST .../restore`?
  2. Why does the restore handler create a `"pre-restore"` auto-snapshot *before* bumping `restoreCount`?
  3. What happens to `< newEpoch` rows in `CollabUpdate` once `restoreCount` increments?
  4. How does a peer browser already editing in Epoch `N` transition safely to Epoch `N + 1`?
- **Expected Findings**:
  - Inside `withLock(docId)`: (1) `flushLocked()` materializes recent keystrokes, (2) verify `expectedRestoreCount` (stale-epoch restore guard → `409`), (3) pre-restore auto-snapshot preserves overwritten state, (4) `fencing.guardedUpdate` (`versionRoutes.js:180`) updates `{ content, snippet, wordCount, $inc: { restoreCount: 1 } }` under fence check and writes `Version(kind: "restore", restoredFrom)`, (5) `startEpochLocked(docId, newEpoch)` removes old `< newEpoch` `CollabUpdate` rows (on first `loadRoom()` in the new epoch, `collabService.js:106` seeds `seq = 1` and updates `collabMaterializedSeq: 1`).
  - Server broadcasts `"document-restored"` to `io.to(docId)` (across cluster via Redis); open clients call `session.reset(newEpoch)`, incrementing `this.generation` (discarding old ACKs), destroying old `Y.Doc`, building fresh `Y.Doc`, and calling `start()`.
- **Common Mistakes**:
  - Trying to apply an inverted Delta onto the existing `Y.Doc` (would allow offline stale clients in Epoch `N` to re-merge pre-restore text).

---

## Navigation Challenge 7: Find How an Offline Draft Is Recovered

- **Starting File**: `frontend/src/TextEditor.js` (`saveDraft`, `checkDraft`, recovery handlers)
- **Expected Investigation Path**:
  1. `frontend/src/TextEditor.js` (`DRAFT_THROTTLE_MS = 400`, `MAX_HASH_LENGTH`, `MAX_BASE_LENGTH`, `markAcked`, draft write on offline `text-change`)
  2. `frontend/src/lib/drafts.js` (`saveDraft`, `loadDraft`, `clearDraft`, `pruneDrafts`, `hashContent`, `classifyDraft`, `rebaseDraft`)
  3. `frontend/src/components/RecoveryDialog.js` (user prompts: Merge / Replace / Keep Server / Discard)
- **Functions to Locate**: `saveDraft()`, `hashContent()`, `classifyDraft()`, `rebaseDraft()`, `pruneDrafts()`
- **Questions to Answer**:
  1. What 5 properties are stored inside each `ode_draft_v1:<docId>` entry in `localStorage`?
  2. How does `hashContent()` avoid false `stale` alerts when Quill Delta attribute keys are ordered differently (`{ bold: true, italic: true }` vs `{ italic: true, bold: true }`)?
  3. Explain the exact 4 outcomes returned by `classifyDraft(draft, server)`.
  4. In `rebaseDraft(Delta, baseOps, draftOps, currentOps)`, explain what `base.diff(mine)`, `base.diff(theirs)`, and `theirs.transform(mine, true)` compute.
- **Expected Findings**:
  - Record stores `{ content, baseUpdatedAt, baseHash, epoch, savedAt }` plus optional `baseContent` when `< MAX_BASE_CHARS = 1_000_000`. `pruneDrafts()` caps at `MAX_DRAFTS = 20` and `MAX_AGE_MS = 30 days`.
  - `hashContent()` canonicalizes JSON recursively with sorted object keys (`canonical()`) and computes 32-bit FNV-1a `${len}:${hex}`.
  - Outcomes: `"none"`, `"identical"`, `"recover"` (server hash unchanged since `baseHash`), `"stale"` (`reason: "restored"` if `draft.epoch !== server.restoreCount`, or `"newer-server"` if `baseHash` differs).
  - `rebaseDraft()` computes 3-way Operational Transformation (`mine = base.diff(draft)`, `theirs = base.diff(current)`, `delta = theirs.transform(mine, true)`) so the offline user's edits land at adjusted indices atop peers' newer server state after saving a safety checkpoint.
- **Common Mistakes**:
  - Assuming drafts sync across different browsers or survive incognito close (they are strictly local origin `localStorage`).

---

## Navigation Challenge 8: Trace How PDF Export Is Isolated

- **Starting File**: `backend/src/routes/exportRoutes.js` (`GET /:id/pdf`, `GET /:id/docx`, `GET /:id/markdown`)
- **Expected Investigation Path**:
  1. `backend/src/routes/exportRoutes.js` (`guard = [requireAuth, withDocumentAccess("read")]`, separate `/pdf`, `/docx`, `/markdown` routes)
  2. `backend/src/services/deltaConverters.js` (`deltaToHtml`, `escapeHtml`, `safeUrl`, `safeFilename`)
  3. `backend/src/services/pdfService.js` (`buildHtml`, `renderRemote`, `%PDF-` header check)
  4. `backend/src/services/pdfRenderCore.js` (`acquire`, `release`, `isolation`, `renderHtml`)
  5. `renderer/server.js` & `renderer/Dockerfile` & `deploy/nginx-render-proxy.conf` & `docker-compose.yml`
- **Functions to Locate**: `deltaToHtml()`, `escapeHtml()`, `safeUrl()`, `buildHtml()`, `renderRemote()`, `acquire()`, `isolation()`
- **Questions to Answer**:
  1. Why is `guard` (`withDocumentAccess("read")`) critical *before* reading `req.doc.content` for export?
  2. What happens to `http://` or `https://` image URLs inside `buildHtml(doc)` before sending HTML to Chromium?
  3. List all container/Chromium/proxy security defenses protecting `ode-renderer`.
  4. What guarantees `pdfService.js` doesn't accept a proxy `502` HTML error page masquerading as a `.pdf` download?
- **Expected Findings**:
  - `withDocumentAccess("read")` authorizes the user (`404` for strangers) AND executes `collab.flush(id)` so exports reflect keystrokes typed 100 ms earlier.
  - `deltaConverters.js` escapes all text/attributes and filters links; `buildHtml()` additionally strips external `http(s)` image URLs (`data:image/` only or stripped) to prevent SSRF or tracking pixel leakage.
  - `docker-compose.yml` isolates `renderer` on `internal: true` (`gateway_mode_ipv4: isolated`), `read_only: true`, `cap_drop: [ALL]`, non-root user; `pdfRenderCore.js` / `renderer/server.js` enforce `setJavaScriptEnabled(false)`, `setRequestInterception(true)` (`data:` only), optional `unshare -n` (`isolation()`), and bounded concurrency (`PDF_CONCURRENCY=2`, `PDF_QUEUE=6`).
  - `renderRemote()` verifies `redirect: "error"`, HTTP `200`, `content-type: application/pdf`, `<= PDF_MAX_BYTES (50 MB)`, and leading `%PDF-` magic bytes.
- **Common Mistakes**:
  - Assuming `backend` spawns Chromium locally inside its own container in production (`puppeteer-core` / Chromium live in `renderer`, not `backend/Dockerfile`).

---

## Navigation Challenge 9: Identify How Authentication & Authorization Work

- **Starting File**: `frontend/src/AuthContext.js` + `backend/src/routes/authRoutes.js`
- **Expected Investigation Path**:
  1. `frontend/src/LoginPage.js` & `frontend/src/AuthContext.js` (`signInWithGoogle`, `refresh`, `signOut`, `CSRF`)
  2. `frontend/src/lib/api.js` (`getLiveToken`, `setLiveToken`, `api()` single-flight 401 refresh)
  3. `backend/src/routes/authRoutes.js` (`/nonce`, `/google`, `/refresh`, `/logout`, `GOOGLE_CLIENT_ID` check)
  4. `backend/src/services/sessions.js` (`create`, `rotate`, `endAll`, `issueAccess`, `csrfOk`, `REFRESH_GRACE_MS`)
  5. `backend/src/middleware/auth.js` (`requireAuth`, `tokenVersion` check)
  6. `backend/src/middleware/documentAccess.js` (`withDocumentAccess`) & `backend/src/services/access.js`
- **Functions to Locate**: `create()`, `rotate()`, `csrfOk()`, `issueAccess()`, `requireAuth()`, `withDocumentAccess()`, `getDocumentAccess()`
- **Questions to Answer**:
  1. How does `POST /auth/nonce` bind a Google Sign-In credential to a single login attempt?
  2. How does `sessions.js:rotate()` tell the difference between two tabs refreshing concurrently vs. a stolen refresh cookie replayed 1 minute later?
  3. Why does `middleware/auth.js` query `User.findById` (checking `tokenVersion`) instead of purely trusting JWT signature verification?
  4. What HTTP status code does `withDocumentAccess` return when an authenticated user requests a valid document ID on which they have no role vs. when they are `"viewer"` on an `"edit"` route?
- **Expected Findings**:
  - `/auth/nonce` stores random `nonceHash` in `AuthNonce` (TTL); `LoginPage` passes raw nonce to Google GSI; `/auth/google` consumes the nonce via atomic `findOneAndDelete` and verifies Google ID token `nonce === sha256` / payload nonce match (`fail-closed` if `GOOGLE_CLIENT_ID` unset).
  - `rotate()` atomically swaps `refreshHash -> prevHash` via `findOneAndUpdate`. If not found, presenting `prevHash` within `REFRESH_GRACE_MS` (`10 s`) returns `409` `{ error: "race" }` so Tab 2 retries; presenting `prevHash` *after* `10 s` runs `findOneAndDelete` (theft detected → terminates session).
  - Checking `User.tokenVersion` (plus `Session.exists` when `sid` present) enables *instant* server-side logout/session revocation before the 15-minute access JWT naturally expires.
  - Non-members receive `404` (`"Document not found"`) so existence is never leaked; under-privileged members (`viewer` requesting `edit`) receive `403`.
- **Common Mistakes**:
  - Sending `Authorization` header for refresh or storing the refresh cookie readable by JS (cookie is `HttpOnly`, `Path=/auth`, guarded by `X-ODE-CSRF: 1` + `Origin`).

---

## Navigation Challenge 10: Find Where Role Changes Affect Active Editing Sessions

- **Starting File**: `frontend/src/ShareModal.js` → `backend/src/routes/shareRoutes.js`
- **Expected Investigation Path**:
  1. `backend/src/routes/shareRoutes.js` (`POST /:id/share`, `PATCH /:id/share/:userId`, `DELETE /:id/share/:userId`, `POST /:id/transfer-ownership`, `revalidate`)
  2. `backend/src/services/ownership.js` (`transferOwnership`)
  3. `backend/src/sockets/collaborationSocket.js` (`revalidateDocument`, `io.to(docId)`, `role-changed`, `access-revoked`, periodic `SOCKET_REVALIDATE_MS = 30000`, per-event `yjs-update` ACL check)
  4. `frontend/src/TextEditor.js` & `frontend/src/lib/collabSession.js` (`canEdit`, `blocked`)
- **Functions to Locate**: `revalidate()`, `revalidateDocument()`, `transferOwnership()`, `bucketsFor()`, `CollabSession.canEdit`
- **Questions to Answer**:
  1. Immediately when `PATCH /:id/share/:userId` downgrades User B from `"editor"` to `"viewer"`, how is User B's open browser tab notified (potentially across a different backend instance)?
  2. What two secondary enforcement layers stop User B from mutating the document if they block or drop the `"role-changed"` WebSocket notification?
  3. If User B is removed (`DELETE /:id/share/:userId`), what socket event kicks them out and what does `TextEditor.js` do?
  4. Why does `transferOwnership()` use an update aggregation pipeline inside `findOneAndUpdate`?
- **Expected Findings**:
  - `shareRoutes.js` calls `revalidate(req, doc._id)`, invoking `io.revalidateDocument(docId)` across cluster workers (`fetchSockets` / room broadcast via `@socket.io/redis-adapter`).
  - `collaborationSocket.js` pushes `"role-changed"` (or `"access-revoked"` + `socket.leave(docId)` + disconnect) to affected sockets, updates `socket.data.role`, runs a `SOCKET_REVALIDATE_MS` (`30 s`) timer as backup, AND checks `getDocumentAccess` on every incoming `"yjs-update"` (`forbidden` → client sets `blocked = true`).
  - `TextEditor.js` switches Quill to read-only (`quill.disable()`) and updates `session.role`/`role` on `"role-changed"`, and calls `goHome(...)` (`toast.error` + `navigate("/")`) immediately on `"access-revoked"`.
  - `transferOwnership()` atomically validates `owner: from`, promotes `to` to `owner`, filters `to`/`from` out of `collaborators`, and appends `{ userId: from, role: "editor" }` in a single `w: "majority"` operation so racing transfers or shares cannot overwrite each other.
- **Common Mistakes**:
  - Assuming role checks only run once on WebSocket connect (they run live on mutation, on `shareRoutes` trigger, and periodically every `30 s`).

---

# PART 3 — PRACTICAL MODIFICATION CHALLENGES (15 PROGRESSIVE EXERCISES)

Each challenge below is a realistic, architecture-compatible engineering task on **Docs / Online Document Editor (ODE)**. Do **not** skip inspecting the cited files before coding. Never violate the **8 Non-Negotiable Project Invariants** (`14-feature-modification-guide.md`).

---

## Challenge 1 (Beginner): Add an Inline Code (`ql-code`) Toolbar Button

- **Requirements**:
  - Add a monospace inline code formatting toggle (`className="ql-code"`) next to Bold/Italic/Underline/Strikethrough in the editor toolbar so writers can format variable names inline (note: Quill 2 and `deltaConverters.js` already support `{ attributes: { code: true } }`, while the toolbar button is currently missing).
- **Files Likely to Change**:
  - `frontend/src/components/EditorToolbar.js`
  - `frontend/src/lib/rangeHighlight.js` (`INLINE_FORMATS` if needed)
  - `frontend/src/__tests__/collab.test.js` & `backend/test/converters.test.js`
- **Existing Implementation to Understand**:
  - `EditorToolbar.js:1-57` (how Quill binds toolbar DOM buttons via class names like `ql-bold` inside `memo(EditorToolbar)`).
  - `deltaConverters.js:54` (`if (a.code) html = '<code>' + html + '</code>'`).
- **Implementation Steps**:
  1. Add `<button type="button" className="ql-code" aria-label="Inline code" title="Inline code" />` inside the inline-formatting `<span className="ql-formats">` group in `EditorToolbar.js`.
  2. Check `rangeHighlight.js:66-72` (`INLINE_FORMATS`) to verify highlighting over inline-coded text behaves cleanly.
  3. Test selecting text, toggling inline code, reloading, and exporting Markdown/PDF.
- **Project Invariants to Preserve**:
  - **Invariant #7**: Keep `EditorToolbar` wrapped in `memo(EditorToolbar)` with no reactive props.
  - **Invariant #8**: Preserve `escapeHtml` inside `runToHtml` (`deltaConverters.js:53-54`).
- **Tests to Add**:
  - Assert `deltaToHtml` and `deltaToMarkdown` round-trip `{ insert: "foo", attributes: { code: true } }` in `backend/test/converters.test.js`.
  - Verify Yjs CRDT round-trip via `bindQuill` in `frontend/src/__tests__/collab.test.js`.
- **Acceptance Criteria**: Clicking the toolbar button toggles inline code in Quill, syncs live to collaborators, and renders `<code>` in PDF and backticks in Markdown exports.
- **Regression Risks**: Passing reactive props into `EditorToolbar` breaks Quill picker bindings on every re-render.

---

## Challenge 2 (Beginner): Add Estimated Reading Time to the Status Bar

- **Requirements**:
  - Display estimated reading time (e.g., `~2 min read` at 200 words/min, `< 1 min read` when `0 < words < 200`) next to word and character counts in `TextEditor.js`'s bottom status bar, adapting naturally when text is selected.
- **Files Likely to Change**:
  - `frontend/src/lib/format.js`
  - `frontend/src/TextEditor.js`
  - `frontend/src/__tests__/ui.test.js`
- **Existing Implementation to Understand**:
  - `frontend/src/TextEditor.js:647-653` (where `counts` `{ words, chars, selWords }` is derived) and `:1173-1189` (`<footer className={styles.statusbar}>`).
  - `frontend/src/lib/format.js` (`countWords`).
- **Implementation Steps**:
  1. Export pure helper `readingTimeLabel(words)` in `lib/format.js`.
  2. Render `· {readingTimeLabel(counts.selWords > 0 ? counts.selWords : counts.words)}` inside `TextEditor.js` footer when `words > 0`.
  3. Ensure mobile responsiveness (`styles.dot` / compact spacing).
- **Project Invariants to Preserve**:
  - **Invariant #5**: Do not alter Quill selection/text indices or `plainTextOf` behavior.
- **Tests to Add**: Unit tests in `frontend/src/__tests__/ui.test.js` covering `0`, `42`, `200`, and `1,250` words.
- **Acceptance Criteria**: Status bar updates live as edits stream in remotely or locally without perceptible lag.
- **Regression Risks**: Computing reading time across huge documents by calling `quill.getText()` redundantly; reuse existing `counts.words`.

---

## Challenge 3 (Beginner): Surface Offline Checkpoint Guard & Last-Saved Timestamp More Clearly

- **Requirements**:
  - Currently, `EditorStatus.js` only shows `lastSaved` inside a hover `title` tooltip when `saveState === "saved"`. Display a concise relative saved time badge (`Saved · 2m ago`) on wide viewports and ensure `HistoryPanel.js` shows an explicit tooltip explaining why `Save checkpoint` is disabled while offline.
- **Files Likely to Change**:
  - `frontend/src/components/EditorStatus.js`
  - `frontend/src/components/HistoryPanel.js`
  - `frontend/src/styles/TextEditor.module.css`
- **Existing Implementation to Understand**:
  - `EditorStatus.js:12-38` (`conn`, `saveState`, `lastSaved`, `timeAgo(lastSaved)`).
  - `HistoryPanel.js:26-44` (`offline`, `onCreateCheckpoint`, checkpoint button `disabled` prop).
- **Implementation Steps**:
  1. Update `EditorStatus.js` to append `· ${timeAgo(lastSaved)}` when `saveState === "saved" && lastSaved` (guarded by CSS media/span wrapping on narrow screens).
  2. In `HistoryPanel.js`, add a descriptive `title` on the disabled checkpoint button when `offline` is true (`"Reconnect to save a server checkpoint"`).
- **Project Invariants to Preserve**: Keep `"offline > error > saving > unsaved > saved"` precedence strictly untouched in `EditorStatus.js`.
- **Tests to Add**: Render `EditorStatus` with various `conn` / `saveState` / `lastSaved` props in `frontend/src/__tests__/ui.test.js`.
- **Acceptance Criteria**: Offline state still dominates status display; tooltips clearly communicate why checkpoints require server connectivity.
- **Regression Risks**: Overlapping pills in top navbar at narrow tablet widths if CSS fails to truncate gracefully.

---

## Challenge 4 (Beginner): Add a Keyboard Shortcut (`Mod+Shift+H`) to Toggle History Panel

- **Requirements**:
  - Wire `Cmd+Shift+H` (Mac) / `Ctrl+Shift+H` (Windows/Linux) to toggle the Version History panel in `TextEditor.js`, and list the new shortcut in the Shortcuts help modal.
- **Files Likely to Change**:
  - `frontend/src/TextEditor.js`
  - `frontend/src/__tests__/ui.test.js`
- **Existing Implementation to Understand**:
  - `TextEditor.js:84-91` (`SHORTCUTS` table data) and `TextEditor.js:891-910` (`onKey` global `keydown` listener).
- **Implementation Steps**:
  1. In `onKey`, detect `mod && e.shiftKey && e.key.toLowerCase() === "h"` (`phase === "ready"`), call `e.preventDefault()`, and toggle History panel open/closed.
  2. Add `["Version history", isMac ? "⇧⌘H" : "Ctrl+Shift+H"]` to the keyboard shortcuts list.
- **Project Invariants to Preserve**: Do not shadow existing `Mod+S` (`saveNow()`), `Mod+F` (`setShowFind(true)`), or `Mod+/` (`setShowShortcuts(true)`).
- **Tests to Add**: Dispatch keyboard event in JSDOM test or verify shortcut helper logic.
- **Acceptance Criteria**: Pressing `Mod+Shift+H` opens History when closed and closes it when open, for any role (`owner`, `editor`, `commenter`, `viewer`).
- **Regression Risks**: Interfering with browser "History" shortcut (`Ctrl+H` without Shift on Chrome Windows/Linux)—requiring `e.shiftKey` prevents overriding native browser history cleanly.

---

## Challenge 5 (Beginner–Intermediate): Add Plain-Text (`.txt`) Export End-to-End

- **Requirements**:
  - Expose `GET /export/:id/txt` returning sanitized plain text using the existing `deltaToPlainText()` helper, and add `"Plain text (.txt)"` to the editor Export menu.
- **Files Likely to Change**:
  - `backend/src/routes/exportRoutes.js`
  - `frontend/src/TextEditor.js`
  - `backend/test/converters.test.js` & `backend/test/api.test.js`
- **Existing Implementation to Understand**:
  - `backend/src/routes/exportRoutes.js:34,97-105` (`guard = [requireAuth, withDocumentAccess("read")]`, `/markdown` handler, `attach()`, `safeFilename()`).
  - `backend/src/services/deltaConverters.js:178-182` (`deltaToPlainText`).
  - `frontend/src/TextEditor.js:702-708,1022-1030` (`exportAs` + Export `<Menu>` items).
- **Implementation Steps**:
  1. Add `deltaToPlainText` import and `router.get("/:id/txt", ...guard, ...)` in `exportRoutes.js`, setting `Content-Type: text/plain; charset=utf-8` and `safeFilename(req.doc.title, "txt")`.
  2. Verify `exportAs("txt", "Plain text")` in `TextEditor.js` flushes unsaved edits (`if (canEdit && q) await saveNow()`) and downloads `${title}.txt`.
- **Project Invariants to Preserve**:
  - **Invariant #1**: Always use `...guard` (`requireAuth` + `withDocumentAccess("read")`) so strangers get `404` and authorized exports flush `CollabUpdate` first.
- **Tests to Add**: Unit test `deltaToPlainText` with images/headers + API test checking `401`, `404` (stranger), and `200 text/plain` (viewer).
- **Acceptance Criteria**: Live keystrokes typed `< 100 ms` earlier appear in the downloaded `.txt` file; strangers receive `404`.
- **Regression Risks**: Skipping `guard` would allow un-flushed stale exports or unauthorized document probing.

---

## Challenge 6 (Intermediate): Improve Missing-Document & Revoked-Access Recovery States

- **Requirements**:
  - Enhance the error view shown when `TextEditor.js` encounters `404` (`Document not found`) or live `"access-revoked"`, giving the user distinct messaging, preserved local unsaved draft notice (if `loadDraft(id)` exists), and a 1-click button back to Dashboard `/`.
- **Files Likely to Change**:
  - `frontend/src/TextEditor.js`
  - `frontend/src/styles/TextEditor.module.css`
- **Existing Implementation to Understand**:
  - `TextEditor.js` error phase rendering + `"access-revoked"` socket handler + `loadDraft(id)` in `frontend/src/lib/drafts.js`.
- **Implementation Steps**:
  1. Distinguish initial load failure (`404` vs network error) vs live revocation (`access-revoked`).
  2. Check `loadDraft(id)` cleanly on error/revocation so if the user had unsaved edits when access was revoked, show a non-alarming note (`"Your unsaved edits are still kept on this device if access is restored"`).
  3. Add Retry button only for transient network/`503` errors, not `404`/revoked.
- **Project Invariants to Preserve**: Never leak whether a `404` ID exists for another user (**Invariant #1**). Never discard `ode_draft_v1:<id>` automatically on `404`/revocation.
- **Tests to Add**: Frontend test checking UI text on `404` vs `"access-revoked"` without throwing when `localStorage` contains a draft.
- **Acceptance Criteria**: Clean empty/error cards render with zero unhandled exceptions; unsaved local drafts survive live role removal.
- **Regression Risks**: Calling `saveNow()` during `"access-revoked"` retry loops.

---

## Challenge 7 (Intermediate): Replace Silent `MAX_COMMENT` Truncation With `400` Validation & Visual Counter

- **Requirements**:
  - Note: `commentRoutes.js:10-14` **currently defines `const MAX_COMMENT = 4000`** and silently truncates incoming comment/reply bodies via `value.trim().slice(0, MAX_COMMENT)` in `cleanText()`. Replace this silent data truncation with an explicit HTTP `400` validation error (either retaining `4000` or enforcing a documented `2000`-char cap consistently with `Comment.js` `maxlength`), and render a remaining-character counter in `SidePanel.js` once the author enters 80%+ of the limit (`3,200+` for `4000`, or `1,600+` if set to `2000`).
- **Files Likely to Change**:
  - `backend/src/models/Comment.js`
  - `backend/src/routes/commentRoutes.js` (`cleanText`, `MAX_COMMENT`, `POST /`, `POST /:id/reply`)
  - `frontend/src/components/SidePanel.js`
  - `backend/test/commentsWorkflow.test.js` & `frontend/src/__tests__/commentThreads.test.js`
- **Existing Implementation to Understand**:
  - `commentRoutes.js:10-15,66-67,157-158` (`MAX_COMMENT = 4000`, `cleanText` silent `.slice`), `CommentSchema` (`Comment.js:15,43`).
  - `SidePanel.js` new comment composer and reply composer.
- **Implementation Steps**:
  1. Decide/document `MAX_COMMENT` (`4000` backward-compatible with existing data, or explicit `2000`) in `commentRoutes.js` and mirror `maxlength` on `CommentSchema.text` / `replies.text`.
  2. Replace silent `.slice(0, MAX_COMMENT)` in `cleanText()` (or return a clear `400` JSON error when `trimmed.length === 0 || text.length > MAX_COMMENT`).
  3. Add controlled counter badge (`{MAX_COMMENT - text.length} left`) in `SidePanel.js` near the limit.
- **Project Invariants to Preserve**: Keep existing `QUOTE_MAX = 400` and `notifyChanged` cross-instance broadcast intact; preserve `replies.userId` `ref: "User"`.
- **Tests to Add**: `400` test on oversized (`MAX_COMMENT + 1`-char) comment and reply in `commentsWorkflow.test.js`; UI counter visibility test in `commentThreads.test.js`.
- **Acceptance Criteria**: Oversized payloads return explicit `400` instead of silent truncation; UI warns authors before hitting the limit.
- **Regression Risks**: Choosing `2,000` instead of `4,000` halves the existing documented comment size; preserve whitespace/newlines inside body (`trimmed.length > 0` check before measuring full length).

---

## Challenge 8 (Intermediate): Add Inline Toolbar Filter Pills & Mobile Filter Tests for `DocumentsDashboard.js`

- **Requirements**:
  - Note: `DocumentsDashboard.js:30,58-100,152-160` **already implements** `filter` state (`"all" | "owned" | "shared" | "starred"`), `counts`, and navigation via `AppSidebar`. Extend this by adding compact one-click filter pills (`All`, `Owned by me`, `Shared with me`, `Starred` with counts) directly inside the dashboard toolbar/top bar on wide and mobile viewports so users don't have to open the mobile drawer to switch filters, plus add Jest unit tests covering all filter combinations.
- **Files Likely to Change**:
  - `frontend/src/DocumentsDashboard.js`
  - `frontend/src/styles/DocumentsDashboard.module.css`
  - `frontend/src/__tests__/ui.test.js`
- **Existing Implementation to Understand**:
  - `frontend/src/DocumentsDashboard.js:28,30,58-100` (existing `TITLES`, `filter`, `counts`, `visible`, and `const myId = userIdOf(user)` at `line 70`).
  - `frontend/src/hooks/useDocuments.js` (client state for listing, starring, renaming, deleting).
- **Implementation Steps**:
  1. Reuse the existing `filter`, `setFilter`, and `counts` values in `DocumentsDashboard.js` to render pill buttons (`aria-pressed={filter === key}`) above the document grid/list.
  2. Verify empty states (`query`, `"starred"`, `"shared"`, `"owned"`) and CSS responsive spacing in `DocumentsDashboard.module.css`.
- **Project Invariants to Preserve**: Do not leak or request `Document.content` in dashboard fetches (`select("-content")`).
- **Tests to Add**: Add frontend RTL tests verifying combining `"shared"` / `"starred"` filter pills + search string filters accurately and syncs with `AppSidebar` without extra API calls.
- **Acceptance Criteria**: Zero extra API calls when switching filter pills; starring a document updates the `"Starred"` filter count and list immediately.
- **Regression Risks**: Comparing raw object references instead of existing `userIdOf(user)` (`DocumentsDashboard.js:70`) and `String(d.owner)`.

---

## Challenge 9 (Intermediate): Enrich `RecoveryDialog.js` With Word Diff Summary & Local Draft Timestamp

- **Requirements**:
  - Improve `RecoveryDialog.js` so users seeing `"Recover unsaved changes?"` can immediately compare net word delta (`+N words` / `-N words`) between their local draft and the server copy, and see whether a safety checkpoint will be auto-saved before applying.
- **Files Likely to Change**:
  - `frontend/src/components/RecoveryDialog.js`
  - `frontend/src/__tests__/drafts.test.js`
- **Existing Implementation to Understand**:
  - `RecoveryDialog.js:16-71` (`draft`, `kind`, `reason`, `serverContent`, `merge`, `countWords`, `plainTextOf`).
- **Implementation Steps**:
  1. Compute `draftWords = countWords(draftText)` and `serverWords = countWords(plainTextOf(serverContent))` and render the net signed difference `(draftWords - serverWords)` in the comparison header.
  2. Highlight the merge vs replace badge cleanly so users understand whether `baseContent` exists for 3-way OT merge.
- **Project Invariants to Preserve**: Never auto-apply a draft without explicit button click, and never remove ` RecoveryDialog`'s non-dismissible (`dismissible={false}`) guard.
- **Tests to Add**: Render `RecoveryDialog` with `kind="stale"`, `reason="newer-server"` with and without `baseContent` in `drafts.test.js`.
- **Acceptance Criteria**: Clear visual distinction between 3-way `"Merge my changes"` vs destructive `"Recover anyway"` (with guaranteed pre-recovery checkpoint).
- **Regression Risks**: Missing `serverContent.ops` edge case (`plainTextOf` handles falsy gracefully—preserve that safety).

---

## Challenge 10 (Intermediate–Advanced): Add Page Orientation (`?orientation=landscape`) to PDF Export

- **Requirements**:
  - Allow users to pass `?orientation=landscape` (`portrait` default) to `GET /export/:id/pdf` while rejecting any invalid orientation value with `400`, threading options safely into Puppeteer's `page.pdf(...)` call in `pdfRenderCore.js` and `renderer/server.js`.
- **Files Likely to Change**:
  - `backend/src/routes/exportRoutes.js`
  - `backend/src/services/pdfService.js`
  - `backend/src/services/pdfRenderCore.js`
  - `renderer/server.js`
  - `backend/test/pdfExport.test.js` & `backend/test/rendererService.test.js`
- **Existing Implementation to Understand**:
  - `exportRoutes.js:36-49` (`renderDocument`), `pdfService.js:9,41-68` (`@page { size: A4; }`, `renderRemote`), `pdfRenderCore.js:46-81` (`renderHtml`, `format: "A4"` at `line 67`), and `renderer/server.js:26` (`Content-Type: text/html`).
- **Implementation Steps**:
  1. Validate `req.query.orientation` strictly against `["portrait", "landscape"]` in `exportRoutes.js` (`400` otherwise).
  2. Pass `landscape` via a query parameter (e.g., `/render?orientation=landscape` validated inside `renderer/server.js`) so the strict `Content-Type: text/html` contract at `renderer/server.js:26` stays intact.
  3. Keep `format: "A4"` (`pdfRenderCore.js:67`, matching `@page { size: A4 ... }` in `pdfService.js:9`) and pass `landscape: orientation === "landscape"` to `page.pdf(...)`.
- **Project Invariants to Preserve**:
  - **Invariant #8**: Preserve `redirect: "error"`, `%PDF-` header check, `50 MB` cap, bounded concurrency (`acquire`/`release`), and isolated network settings.
- **Tests to Add**: Verify `400` on `?orientation=evil` and verify Puppeteer/renderer option forwarding in `rendererService.test.js`.
- **Acceptance Criteria**: Landscape PDFs render horizontally; invalid values fail closed with `400`.
- **Regression Risks**: Breaking compatibility between `backend` and `ode-renderer` during rolling updates if `renderer/server.js` stops accepting plain `text/html` POST bodies—keep query param or backward-compatible header.

---

## Challenge 11 (Intermediate–Advanced): Display Word Delta (`+N / -M`) Between Consecutive Versions in `HistoryPanel.js`

- **Requirements**:
  - Show how many words were added/removed compared to the preceding revision (`+14 words`, `-3 words`) on each row of `HistoryPanel.js`, using existing immutable `Version.wordCount` metadata without fetching extra `content` payloads.
- **Files Likely to Change**:
  - `frontend/src/components/HistoryPanel.js`
  - `frontend/src/styles/HistoryPanel.module.css`
  - `frontend/src/__tests__/ui.test.js`
- **Existing Implementation to Understand**:
  - `HistoryPanel.js:45-75` (versions sorted newest-first, paginated with `limit=30` & `before=last.versionNumber`).
  - `backend/src/models/Version.js:32` (`wordCount`, `charCount` returned in list endpoint).
- **Implementation Steps**:
  1. Compare `versions[i].wordCount - versions[i + 1].wordCount` (`versions[i + 1]` is the chronologically older adjacent item in descending order).
  2. For the last loaded item when `hasMore === true`, omit the delta rather than falsely showing `+totalWords` as if compared to `0`.
  3. Style positive/negative deltas concisely beside existing date/author text.
- **Project Invariants to Preserve**: Keep keyset pagination (`?before=`) and version immutability untouched; never fetch `Version.content` for list rows.
- **Tests to Add**: Unit test verifying `hasMore=true` suppresses delta on the page boundary row while computing accurate signed differences elsewhere.
- **Acceptance Criteria**: Zero extra backend queries; boundary row never shows misleading huge positive delta when older pages exist.
- **Regression Risks**: Computing delta as `versions[i+1] - versions[i]` (wrong sign because array is descending newest-first).

---

## Challenge 12 (Advanced): Add Comment Search & Author Filter in `SidePanel.js` Without Editor Re-Renders

- **Requirements**:
  - Add a lightweight search input + `"Mine only"` filter pill inside `SidePanel.js` (`Comments` tab) to filter threads by quote, comment text, reply text, or author, without propagating keystrokes into `TextEditor.js` or forcing Quill toolbar/body re-renders.
- **Files Likely to Change**:
  - `frontend/src/components/SidePanel.js`
  - `frontend/src/styles/SidePanel.module.css`
  - `frontend/src/__tests__/commentThreads.test.js`
- **Existing Implementation to Understand**:
  - `SidePanel.js:205-334` (how open vs resolved comments are filtered and how `showResolved` toggles locally).
  - `TextEditor.js` (`EditorToolbar` isolation + `SidePanel` props).
- **Implementation Steps**:
  1. Keep `query` and `mineOnly` state purely inside `SidePanel.js` (NOT lifted into `TextEditor.js`).
  2. Memoize filtered open/resolved lists with `useMemo` matching lowercased `c.text`, `c.quote`, `c.userId?.name`, and `c.replies[].text`.
  3. Distinguish empty search match (`"No matching comments"`) from `"No open comments"`.
- **Project Invariants to Preserve**:
  - **Invariant #7**: `TextEditor.js` and `EditorToolbar.js` must experience zero state updates or DOM mutations while typing in the comment filter box.
- **Tests to Add**: Filter tests matching reply bodies and author names in `frontend/src/__tests__/commentThreads.test.js`.
- **Acceptance Criteria**: Fast instant filtering even on 100+ threads; resolved toggle + filter combine orthogonally.
- **Regression Risks**: Lifting filter state to `TextEditor.js` triggers unwanted full-editor component tree reconciliation on every filter keystroke.

---

## Challenge 13 (Advanced): Add Self-Removal (`DELETE /documents/:id/share/me` / `"Leave document"`)

- **Requirements**:
  - Allow an invited collaborator (`viewer`, `commenter`, or `editor`) to remove themselves from a shared document (noted as missing in `FINAL_PRODUCT_AUDIT.md` §5), while refusing owners (`400`: must transfer ownership or delete) and ejecting the caller's live editing sockets across cluster instances.
- **Files Likely to Change**:
  - `backend/src/routes/shareRoutes.js`
  - `backend/src/services/access.js` (read helper usage)
  - `frontend/src/ShareModal.js` or `frontend/src/DocumentsDashboard.js`
  - `backend/test/roles.test.js` & `frontend/src/__tests__/share.test.js`
- **Existing Implementation to Understand**:
  - `shareRoutes.js` (`DELETE /:id/share/:userId` & `revalidate(req, doc._id)`).
  - `collaborationSocket.js` (`revalidateDocument`).
- **Implementation Steps**:
  1. Add `DELETE /documents/:id/share/me` gated by `requireAuth` and `withDocumentAccess("read")` (so strangers receive `404`).
  2. If `req.role === "owner"`, return `400` (`"Owners cannot leave; transfer ownership or delete the document"`).
  3. Atomically pull `req.user.userId` from `Document.collaborators` (`updateOne` / `findOneAndUpdate`, `w: "majority"`), call `revalidate(req, doc._id)`, and refresh dashboard list on frontend.
- **Project Invariants to Preserve**:
  - **Invariant #1**: Strangers still receive `404` (never `403`).
  - Route ordering: Register `DELETE /:id/share/me` **before** `DELETE /:id/share/:userId` in Express so `"me"` is not parsed as an `ObjectId`!
- **Tests to Add**: Test stranger (`404`), owner (`400`), viewer leaving (`200` + socket revocation + vanished from `/documents`), and active collaborator (`200`).
- **Acceptance Criteria**: Former collaborator's active editor tab immediately receives `"access-revoked"`, other collaborators stay uninterrupted, and owner cannot accidentally orphan a document.
- **Regression Risks**: Defining `/:id/share/:userId` before `/:id/share/me` causes Express to treat `"me"` as a `userId` and return `400`/`404`!

---

## Challenge 14 (Advanced): Extend Lock Wait & Slow-Hold Telemetry in `coordination.js` & `metrics.js`

- **Requirements**:
  - Note: `coordination.js:85` **already records** lock acquisition wait times via `metrics.observe("lock_wait_ms", Date.now() - started)`. Extend `utils/metrics.js` and `services/coordination.js` to also increment a threshold counter (`collab_lock_wait_gt_500ms_total`) when wait exceeds `500 ms` and log `log.warn("coordination.slow_lock", ...)` when `fn()` hold duration exceeds `2,000 ms`, enabling operators to alert cleanly before holds approach `LOCK_TTL_MS` (`15,000 ms`).
- **Files Likely to Change**:
  - `backend/src/utils/metrics.js`
  - `backend/src/services/coordination.js`
  - `backend/test/observability.test.js`
- **Existing Implementation to Understand**:
  - `backend/src/utils/metrics.js:1-41` (`inc`, `observe` if supported, snapshot export).
  - `backend/src/services/coordination.js:60-125` (`withRemote`, `withLock`).
- **Implementation Steps**:
  1. Measure `waitMs` before `acquireRemote` returns; increment static counter `collab_lock_wait_gt_500ms_total` when `waitMs > 500`.
  2. Measure `holdMs` around `fn()` inside `withLock`; log `log.warn("coordination.slow_lock", { documentId: String(documentId), holdMs })` if `holdMs > 2000`.
  3. Document thresholds in `RUNBOOKS.md` / observability test.
- **Project Invariants to Preserve**:
  - Never include `documentId` or `userId` inside `metrics.inc(...)` metric names (static low-cardinality metric names only!).
  - Do not catch/swallow errors thrown by `fn()` or `acquireRemote()` inside timing wrappers.
- **Tests to Add**: Verify static metric increments under simulated slow lock in `observability.test.js` and verify `/metrics` output contains zero high-cardinality IDs.
- **Acceptance Criteria**: Slow locks (> 2 s) emit structured JSON warnings and increment static `/metrics` counters with zero lock-correctness regression.
- **Regression Risks**: Putting dynamic doc IDs into metric keys causes unbounded memory growth in `metrics.js`.

---

## Challenge 15 (Advanced Capstone): Improve Cross-Instance Presence Fault Tolerance & Audit Legacy Presence Code

- **Requirements**:
  - First, inspect the repository to confirm that `backend/src/services/presenceService.js` is **unused legacy code** (zero imports in `backend/src/`) and that `/metrics` in `backend/src/server.js:119` and `collaborationSocket.js:260,392` **already expose** `collab_active_rooms` and `socket_connections`. Then extend `broadcastPresence()` (`collaborationSocket.js:102-113`) so that if cross-instance `io.in(documentId).fetchSockets()` fails or times out during a Redis pub/sub blip, it increments a static `socket_presence_fetch_timeouts_total` metric and degrades safely to local-instance sockets (`io.sockets.adapter.rooms`) instead of dropping presence updates silently; add an audit/cleanup test verifying clean cursor removal after worker `SIGKILL`.
- **Files Likely to Change**:
  - `backend/src/sockets/collaborationSocket.js` (`broadcastPresence` lines 102–113)
  - `backend/src/utils/metrics.js` (optional docs/reference)
  - `backend/test/observability.test.js` & `backend/test/integration/cluster.test.js`
  - `backend/src/services/presenceService.js` (remove dead file or add explicit deprecation note if kept for reference)
- **Existing Implementation to Understand**:
  - `collaborationSocket.js:102-113` (`broadcastPresence` using `io.in(documentId).fetchSockets()`), `collaborationSocket.js:260,392` (`socket_connections`), and `backend/src/server.js:119` (`collab_active_rooms`).
  - Confirm `presenceService.js:1-44` has no active callers before modifying/deprecating it.
- **Implementation Steps**:
  1. Audit `broadcastPresence()` (`collaborationSocket.js:102-113`) vs unused `presenceService.js:1-44`.
  2. Bound `io.in(documentId).fetchSockets()` with a short timeout or error catch that increments static `socket_presence_fetch_timeouts_total`, logs `collab.presence_failed`, and emits local-room socket presence rather than returning empty presence.
  3. Verify existing `/metrics` gauges (`collab_active_rooms`, `socket_connections`) alongside the new error counter in `observability.test.js`.
- **Project Invariants to Preserve**:
  - Keep `socket.data` pure JSON-serializable (never place `TokenBucket` or Mongoose docs inside `socket.data`).
  - Keep `METRICS_TOKEN` constant-time auth guard intact on `/metrics`.
- **Tests to Add**: Verify `socket_presence_fetch_timeouts_total` increments and local presence still emits on simulated `fetchSockets` timeout in `observability.test.js`.
- **Acceptance Criteria**: Cross-instance presence degrades gracefully during transient Redis pub/sub timeouts without masking local collaborators or crashing `broadcastPresence()`.
- **Regression Risks**: Unbounded `fetchSockets()` wait blocking `disconnect` cleanup (`leaveCurrentDocument` calls `broadcastPresence` before `collab.release`).

---

# PART 4 — DEBUGGING SIMULATIONS (15 SCENARIOS)

Every scenario below explicitly states whether the underlying defect was **Confirmed in Repository (Historical Bug / Measured Fault / Known Limitation)** or is a **Hypothetical Scenario (Realistic Engineering Simulation)**. Inspect the listed files rather than guessing.

---

## Debugging Simulation 1: Collaborators See Inconsistent Content Between Two Backend Instances
- **Classification**: **Confirmed Known Limitation in Repository** (`RUNBOOKS.md` §6; `collabSession.js:45-48`) + **Hypothetical Infrastructure Misconfiguration** (`REDIS_URL` unset)
- **Symptoms**: Peer A (connected to `backend1`) types 3 paragraphs and sees `"Saved"`. Peer B (connected to `backend2`) still sees stale text 5 seconds later, even though refreshing Peer B's browser immediately displays everything Peer A typed.
- **Possible Causes**:
  1. `backend1` or `backend2` experienced a transient Redis subscriber reconnect and dropped at-most-once pub/sub relays before `"collab-resync"` fired (`RUNBOOKS.md` §6).
  2. One backend started without `REDIS_URL` / `REDIS_SENTINELS` (`backend/src/server.js:184`), disabling `@socket.io/redis-adapter`.
  3. Client anti-entropy (`antiEntropyMs`) or gap detection (`pendingStructs`) hasn't triggered yet or tab is backgrounded (`document.hidden`).
- **Investigation Sequence**:
  1. Check `GET /ready` on every backend: confirm `"redis": "up"` and expected `"coordination"` mode (`"sentinel"` or `"standalone"`, never `"single-instance"` when >1 worker runs).
  2. Inspect backend JSON logs for `redis.not_configured` or reconnect cycles, and `collab.resync_requested`.
  3. Inspect Peer B browser DevTools WS frames for `"yjs-update"`, `"collab-resync"`, or `sync()` runs.
  4. Verify `CollabUpdate` rows in MongoDB (`Document.collabMaterializedSeq` vs `CollabUpdate.seq`).
- **Relevant Files**: `backend/src/server.js:178-212`, `backend/src/services/coordination.js`, `backend/src/sockets/collaborationSocket.js:204-214`, `frontend/src/lib/collabSession.js:45-73`.
- **Logs / Metrics to Inspect**: `redis.not_configured`, `collab.resync_requested`, `collab_resync_requests_total`, `redis_reconnects_total`.
- **Correct Diagnosis**: Either `backend1`/`backend2` lacks shared Redis adapter configuration (causing zero cross-worker relay), or an at-most-once Redis pub/sub blip dropped relays to Peer B before Peer B's next idempotent `yjs-sync` (`30s` visible-tab anti-entropy or page reload).
- **Safe Remediation**: Ensure uniform `REDIS_URL` or Sentinel config on every backend replica; trigger `io.resyncLocalClients()` after subscriber reconnect (verified at `backend/src/server.js:208-210`); verify `collab.sync()` converges on Peer B without altering MongoDB manually.
- **Regression Tests**: `backend/test/integration/cluster.test.js`, `relayRecovery.test.js`, `qa/browser-smoke-cluster.js`.

---

## Debugging Simulation 2: A Stale Frozen Writer Attempts to Persist an Update
- **Classification**: **Confirmed Measured Fault Scenario** (`backend/load/failures.js` Scenario 2; `fencing.test.js`)
- **Symptoms**: After `backend1` suffered a `16-second` JVM-equivalent pause / `SIGSTOP` inside a locked save, logs show `fence.lost` warnings and `collab_fence_lost_total` spikes when `backend1` resumes, while Peer A's editor briefly flashes `"Couldn't save"` then recovers to `"Saved"`.
- **Possible Causes**:
  1. `backend1` paused longer than `LOCK_TTL_MS` (`15000 ms`) while holding `ode:lock:<docId>`.
  2. Redis evicted/expired `backend1`'s lock key; `backend2` acquired the lock and executed `fencing.acquire(docId)`, incrementing `Document.collabFence` (`N -> N+1`).
  3. On wake-up, `backend1` failed `assertHolder` (`commit`, `w: "majority"`) or hit E11000 on unique `{ documentId, epoch, seq }` inside `CollabUpdate`.
- **Investigation Sequence**:
  1. Inspect `backend1` logs for `fence.lost` (`fencing.js:61-65`) and `collab.update_failed`.
  2. Check `/metrics`: verify `collab_fence_lost_total` jumped cleanly and stopped rising (`RUNBOOKS.md` §0).
  3. Verify `Document.collabFence` vs `CollabUpdate` ordered `seq` values in MongoDB—zero duplicate or out-of-order `seq`.
  4. Verify client outbox retry behavior in `CollabSession._failed` / `sync()`.
- **Relevant Files**: `backend/src/services/coordination.js:47-128`, `backend/src/services/fencing.js:61-103`, `backend/src/services/collabService.js:235-320`, `backend/src/models/CollabUpdate.js`.
- **Logs / Metrics to Inspect**: `fence.lost`, `collab_fence_lost_total`, `collab_persist_failures_total`.
- **Correct Diagnosis**: Expected split-brain protection in action! Stale holder `backend1` had its Redis lease lapse during freeze, `backend2` fenced it out via `collabFence`, and `backend1` refused to acknowledge `{ ok: true }` to the client (`Invariant #2` & `#3`). Client `CollabSession` retries via `sync()` cleanly.
- **Safe Remediation**: Do not disable fencing or drop `FENCE_LOST` errors; instead investigate why `backend1` paused > `15s` (CPU starvation, oversized payload, blocking synchronous loop via `eld-hook.js`).
- **Regression Tests**: `backend/test/integration/fencing.test.js` (`ODE_FREEZE=1`), `backend/load/failures.js` Scenario 2.

---

## Debugging Simulation 3: Comment Replies Display `"Unknown user"` in Production While Unit Tests Pass
- **Classification**: **Confirmed Historical Bug Fixed in Repository** (`FINAL_PRODUCT_AUDIT.md` §2 Bug #2; `backend/src/models/Comment.js:40-42`)
- **Symptoms**: All `npm test` unit tests pass locally. Against real MongoDB in staging, top-level comment authors render names and avatars properly, but every reply renders author `"Unknown user"`.
- **Possible Causes**:
  1. Nested subdocument `replies[].userId` in `CommentSchema` omits `ref: "User"`.
  2. `commentRoutes.js` calls `.populate("replies.userId", "name avatar")`, which Mongoose skips or leaves as bare `ObjectId` strings when `ref` is missing in real MongoDB, while `fakeModels.js` manually joins any `userId` field without enforcing `ref`.
- **Investigation Sequence**:
  1. Inspect `Comment.js` `replies` schema field definition vs `commentRoutes.js` `.populate(...)`.
  2. Reproduce in `backend/test/integration/commentThreads.test.js` against real `mongod`.
- **Relevant Files**: `backend/src/models/Comment.js:38-49`, `backend/src/routes/commentRoutes.js`, `backend/test/helpers/fakeModels.js`, `backend/test/integration/commentThreads.test.js`.
- **Logs / Metrics to Inspect**: API JSON response of `GET /comments/:documentId` (`replies[0].userId` returning a string hex ID instead of `{ _id, name, avatar }`).
- **Correct Diagnosis**: Missing `ref: "User"` on `CommentSchema.replies[].userId` masked by permissive in-memory test doubles (`fakeModels.js`).
- **Safe Remediation**: Keep `userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }` in `Comment.js:42` and ensure every new populated reference is tested under `test/integration/` against real `mongod`.
- **Regression Tests**: `backend/test/integration/commentThreads.test.js`.

---

## Debugging Simulation 4: Comment Anchors Shift Off by 2 Characters After Images
- **Classification**: **Hypothetical Scenario (Regression of Verified Design)** (`collabService.js:451`, `rangeHighlight.js:10`, `commentAnchor.js`)
- **Symptoms**: A user inserts 2 screenshots near the top of a document and highlights a sentence below them to add a comment. Collaborators (or post-restore reloads) see the yellow comment highlight shifted 2 characters too far left (or orphaned).
- **Possible Causes**:
  1. Backend `indexText(room.ytext)` or frontend `indexedText(quill)` was accidentally replaced with `ytext.toString()` or `quill.getText()`, which drops or miscounts `{ insert: { image: ... } }` embeds relative to `Y.Text` / Quill indices.
  2. Frontend and backend embed placeholder characters differ (`indexText`/`textStats` use `"\uFFFC"` while `rangeHighlight.js:13` `indexedText` uses `"\u0000"`)—if one is replaced with empty string `""` (`toString()`/`getText()`) rather than length-`1` substitution, offsets drift.
- **Investigation Sequence**:
  1. Compare `indexText(ytext)` (`collabService.js:451-455`) against `indexedText(quill)` (`rangeHighlight.js:10-15`).
  2. Inspect stored `Comment.anchor` (`start`, `end`, `epoch`) vs `Comment.quote` (`TextEditor.js:825` uses `q.getText()` whereas `collabService.js:466` uses `indexText()`) and `Comment.position`.
  3. Trace `resolveComments()` (`collabService.js:492`) and `withLivePositions()` (`commentAnchor.js:40`).
- **Relevant Files**: `backend/src/services/collabService.js:446-528`, `frontend/src/lib/commentAnchor.js`, `frontend/src/lib/rangeHighlight.js:10-15`.
- **Logs / Metrics to Inspect**: Compare `indexText(ytext).slice(pos.index, pos.index + pos.length)` vs `comment.quote`.
- **Correct Diagnosis**: Non-string embeds occupy exactly `1` CRDT slot in Quill and `Y.Text`; omitting the 1-char placeholder (`"\uFFFC"` on backend `indexText`/`textStats`; `"\u0000"` on frontend `indexedText`) shifts all downstream quote/fallback indices by the count of preceding embeds (`Invariant #5`).
- **Safe Remediation**: Preserve length-1 embed substitution consistently (`"\uFFFC"` in `indexText`/`textStats.js` and `"\u0000"` in `indexedText`), and avoid `ytext.toString()`.
- **Regression Tests**: `backend/test/anchors.test.js`, `backend/test/integration/commentAnchors.test.js`, `frontend/src/__tests__/anchor.test.js`.

---

## Debugging Simulation 5: Offline Draft Cannot Be Recovered (or Falsely Triggers Replace Warning)
- **Classification**: **Hypothetical Scenario** (`frontend/src/lib/drafts.js`, `frontend/src/TextEditor.js:58-59`)
- **Symptoms**: Two reported variants: (A) A user types offline in a `600,000`-character document, closes the tab while peers edit another paragraph, reopens later—and `RecoveryDialog` offers `"Recover anyway"` (full replace) instead of `"Merge my changes"`. (B) Another user edits 3 different documents offline, clears browser data / opens another browser, and no draft appears.
- **Possible Causes**:
  1. Variant A: `600,000` chars exceeds `TextEditor.js`'s `MAX_HASH_LENGTH` (`500000`) and `MAX_BASE_LENGTH` (`200000`), or serialized `baseContent` exceeds `MAX_BASE_CHARS` (`1,000,000`) in `drafts.js:14`—so `baseContent` is omitted (`!draft.baseContent`), preventing 3-way `rebaseDraft` merge (`RecoveryDialog.js:19`).
  2. Variant A alt: Document epoch (`restoreCount`) changed on the server while user was offline (`reason === "restored"` disables 3-way merge intentionally).
  3. Variant B: Draft exceeded `MAX_DRAFTS = 20` / `MAX_AGE_MS = 30 days` (`pruneDrafts()`), or user switched browsers/origins (`localStorage` is browser-local), or private browsing quota threw in `saveDraft()`.
- **Investigation Sequence**:
  1. Inspect `localStorage.getItem("ode_draft_v1:" + docId)` in DevTools Application tab (`baseHash`, `baseContent`, `epoch`, `savedAt`, byte size).
  2. Check server `doc.restoreCount` vs `draft.epoch`.
  3. Check character length against `MAX_BASE_LENGTH` (`200000`) and `MAX_HASH_LENGTH` (`500000`).
- **Relevant Files**: `frontend/src/lib/drafts.js:14-133`, `frontend/src/TextEditor.js:56-62,225-245`, `frontend/src/components/RecoveryDialog.js:19,51-54`.
- **Logs / Metrics to Inspect**: Client `localStorage` payload + console warnings (`QuotaExceededError` swallowed silently by `saveDraft` catch).
- **Correct Diagnosis**: For Variant A on >200k-char docs or post-restore epochs, skipping `baseContent` / disabling automatic merge is intentional memory/epoch safety (`markAcked` + `RecoveryDialog`); Recovery still saves a safety checkpoint first.
- **Safe Remediation**: Verify whether `baseContent` was intentionally capped, communicate checkpoint safety to users, and check `RecoveryDialog.js` logic if a smaller doc (<200k) lost `ackedContentRef` due to a bug in `onBase` (`CollabSession._onRemote` line 59).
- **Regression Tests**: `frontend/src/__tests__/drafts.test.js`, `frontend/src/__tests__/collab.test.js`, `qa/browser-smoke-phase2.js`.

---

## Debugging Simulation 6: User Loses Editing Permissions Mid-Session Yet Browser Still Shows Active Edits Briefly
- **Classification**: **Hypothetical Scenario (Edge/Latency Audit of Verified Flow)** (`shareRoutes.js`, `collaborationSocket.js:337-350`)
- **Symptoms**: Owner downgrades Bob from `"editor"` to `"viewer"` in `ShareModal`. Bob happens to lose Wi-Fi for 1 second right before `"role-changed"` fires, types 2 words locally, and asks why the words still appeared on his screen briefly before vanishing/errored.
- **Possible Causes**:
  1. Client socket missed the `"role-changed"` push during transient disconnect (`canEdit` stayed `true` locally until reconnect/next emit).
  2. Once reconnected and emitting `"yjs-update"`, `collaborationSocket.js:337-350` checks `getDocumentAccess` from DB, emits `"role-changed"`, sets `socket.data.role = "viewer"`, and returns `{ ok: false, code: "forbidden" }`.
  3. `CollabSession._send()` sets `this.blocked = true`, `this.needsPush = false`, triggers `onForbidden`, and local un-synced `Y.Doc` edits are refused without corrupting the server DB.
- **Investigation Sequence**:
  1. Check `backend` logs for `collab.update_denied` (`collaborationSocket.js:348`) and `authz_denied_total`.
  2. Trace `shareRoutes.js` `revalidate()` → `io.revalidateDocument(id)` (`collaborationSocket.js:233`).
  3. Inspect `CollabSession._send` (`collabSession.js:140-145`) and `start()` (`173`).
- **Relevant Files**: `backend/src/routes/shareRoutes.js`, `backend/src/sockets/collaborationSocket.js:233-256,337-350`, `frontend/src/lib/collabSession.js:140-185`.
- **Logs / Metrics to Inspect**: `collab.update_denied`, `authz_denied_total`, `shareRoutes` error logs.
- **Correct Diagnosis**: Server authorization is strictly enforced on *every* incoming `"yjs-update"` (`collaborationSocket.js:337`), so zero unauthorized bytes ever enter MongoDB; Bob's Quill buffer was purely optimistic local RAM while offline, discarded/blocked cleanly upon re-sync.
- **Safe Remediation**: Note that currently `onForbidden` (`TextEditor.js:447-450`) and `"role-changed"` (`:495-502`) disable Quill (`quill.disable()`) rather than reloading server state—if discarding un-pushed local DOM text immediately upon revocation is desired, enhance those handlers to trigger a fresh `sync()` or REST reload safely.
- **Regression Tests**: `backend/test/roles.test.js`, `qa/browser-smoke-cluster.js` (live role downgrade case noted in `FINAL_PRODUCT_AUDIT.md` §1.5).

---

## Debugging Simulation 7: Restored Document Version Resurrects Old Deleted Text
- **Classification**: **Hypothetical Scenario (Regression of ADR-005 / Epoch Isolation)** (`versionRoutes.js`, `collabService.js:373`, `collabSession.js:256`)
- **Symptoms**: Alice restores v2 (removing a deleted section from v5). Seconds later, Bob—whose laptop slept with v5 open—wakes up, connects to WebSocket, and suddenly v5's deleted text reappears inside the document.
- **Possible Causes**:
  1. `startEpochLocked` forgot to delete `< newEpoch` `CollabUpdate` rows or `Document.restoreCount` failed to increment inside `versionRoutes.js`.
  2. Server `yjs-update` handler skipped passing `epoch` into `collab.applyClientUpdate`, or client `CollabSession.reset(newEpoch)` reused the old `Y.Doc` instead of destroying it (`Invariant #4`).
  3. Server `collab.sync()` did not check `clientEpoch !== currentEpoch` (`stale` rejection).
- **Investigation Sequence**:
  1. Query MongoDB `Document.restoreCount` vs `CollabUpdate` `epoch` values (`db.collabupdates.distinct("epoch", { documentId })`).
  2. Inspect server logs for `collab.sync_refused` (`code: "stale"`) and `collab.update_stale`.
  3. Audit `collabService.startEpochLocked` (`collabService.js:373`) and `CollabSession.reset()` (`collabSession.js:256`).
- **Relevant Files**: `backend/src/routes/versionRoutes.js`, `backend/src/services/collabService.js:189-245,373-383`, `frontend/src/lib/collabSession.js:256-269`.
- **Logs / Metrics to Inspect**: `collab.sync_refused`, `collab.update_stale`.
- **Correct Diagnosis**: Violated **Invariant #4** (`Never Reuse a Y.Doc Across Epochs`): Bob's old-epoch CRDT vector should be rejected with `{ ok: false, code: "stale", restoreCount }` rather than merged via `Y.applyUpdate`.
- **Safe Remediation**: Restore strict `epoch === currentEpoch` checks in `collabService.sync` and `applyClientUpdate`, delete `< newEpoch` rows in `startEpochLocked`, and verify `CollabSession.reset(newEpoch)` destroys the previous `Y.Doc`.
- **Regression Tests**: `backend/test/versions.test.js`, `backend/test/collab.test.js`, `qa/browser-smoke-phase2.js`.

---

## Debugging Simulation 8: PDF Export Fails With HTTP `503` or `500` in Production
- **Classification**: **Confirmed Operational / Infrastructure Edge + Historical Untested Boundary** (`exportRoutes.js:42-48`, `pdfRenderCore.js:22`, `FINAL_PRODUCT_AUDIT.md` §6)
- **Symptoms**: Clicking `Export → PDF` either fails with `503 Export is busy` / `PDF export is temporarily unavailable` or returns `500 Failed to generate PDF` while `backend` logs `pdf.netns_unavailable` or connection refused from `render-proxy`.
- **Possible Causes**:
  1. `renderer` or `render-proxy` container is down / unhealthy, or `PDF_RENDERER_URL` / `PDF_RENDERER_TOKEN` mismatch (`UNAVAILABLE` → `503`).
  2. More than `PDF_CONCURRENCY + PDF_QUEUE` (`2 + 6 = 8`) simultaneous PDF exports triggered backpressure (`code: "BUSY"` → `503` with `Retry-After: 5`).
  3. `PDF_NETNS=require` was set inside Docker Compose where `cap_drop: [ALL]` forbids `unshare -n` (`pdfRenderCore.js:21`).
  4. `renderRemote()` received an HTML error page instead of `%PDF-` magic bytes, or export exceeded `PDF_MAX_BYTES` (`50 MB`) / `PDF_TIMEOUT_MS` (`30 s`).
- **Investigation Sequence**:
  1. Check `backend` logs around export timestamp and verify HTTP status (`503` vs `500`) + `Retry-After`.
  2. Inspect `renderer` container logs and check `/health` on `render-proxy`/`renderer` internally.
  3. Verify `PDF_NETNS` env (`auto` vs `require`) vs `docker-compose.yml` capabilities.
  4. Test with a minimal 1-line document vs image-heavy document (`PDF_MAX_BYTES = 50 MB`).
- **Relevant Files**: `backend/src/routes/exportRoutes.js:36-49`, `backend/src/services/pdfService.js:41-68`, `backend/src/services/pdfRenderCore.js:11-50`, `renderer/server.js`, `docker-compose.yml`.
- **Logs / Metrics to Inspect**: `pdf.netns_unavailable`, `PDF export failed:`, HTTP `503`/`500` counts (`http_5xx_total`).
- **Correct Diagnosis**: Note that `pdf.netns_unavailable` under `PDF_NETNS=auto` is only a startup *warning* falling back to Chromium flags + Docker network isolation; actual `503` failures indicate either `BUSY` queue saturation (`>8` concurrent) or unreachable/token-mismatched `ode-renderer`, while `PDF_NETNS=require` inside a `cap_drop: ALL` container throws cleanly on every render.
- **Safe Remediation**: Verify `PDF_RENDERER_TOKEN` consistency across `backend` and `renderer`, keep `PDF_NETNS=auto` inside Docker (`cap_drop: ALL`) relying on `internal: true` / `gateway_mode_ipv4=isolated`, and scale `renderer` / tune `PDF_CONCURRENCY` if sustained bursts exceed `8`.
- **Regression Tests**: `backend/test/pdfExport.test.js`, `backend/test/rendererService.test.js`.

---

## Debugging Simulation 9: Refresh Token Replay Terminates Active User's Session Unexpectedly
- **Classification**: **Hypothetical Security / Race Edge Audit** (`sessions.js:47-66`, `authRoutes.js:118`)
- **Symptoms**: A user opens 2 tabs on slow mobile Wi-Fi. One tab recovers, while 12 seconds later the second tab fires a delayed `/auth/refresh` request—suddenly *all* tabs get signed out (`"Session ended"`).
- **Possible Causes**:
  1. Two tabs called `/auth/refresh` nearly simultaneously, OR network packet stall held Tab 2's pre-rotation request longer than `REFRESH_GRACE_MS` (`10,000 ms`).
  2. Tab 1 rotated `secret1 -> secret2`, moving `sha(secret1)` to `prevHash` (`rotatedAt = t0`).
  3. Tab 2's delayed `secret1` arrived at `t0 + 12s > REFRESH_GRACE_MS (10s)`, so `sessions.js:59` treated it as stolen-cookie replay (`findOneAndDelete`), deleted the `Session`, cleared the cookie, and called `io.endUserSessions(userId)`.
- **Investigation Sequence**:
  1. Check `authRoutes.js` logs around `/auth/refresh` (`reuse` vs `race`) and `sessions.js:54-62`.
  2. Inspect browser Network waterfall timing (`X-ODE-CSRF: 1` retries after `409`).
- **Relevant Files**: `backend/src/services/sessions.js:47-67`, `backend/src/routes/authRoutes.js`, `frontend/src/AuthContext.js`.
- **Logs / Metrics to Inspect**: Refresh error codes (`"race"` `409` vs `"reuse"` `401`), `Session` deletion timestamps, `"session-ended"` socket events.
- **Correct Diagnosis**: Presenting a previously rotated `prevHash` outside the `10 s` `REFRESH_GRACE_MS` multi-tab window triggers deliberate cryptographic theft detection (`ADR-006`). Note that `frontend/src/AuthContext.js:19` already uses `navigator.locks.request("ode-refresh", fn)` to serialize refreshes across tabs in supporting browsers, so this scenario applies when `navigator.locks` is unavailable or external network stalls push a concurrent refresh past `10 s`.
- **Safe Remediation**: Keep `REFRESH_GRACE_MS` strictly bounded (`10 s`, never infinite) alongside `navigator.locks` (`AuthContext.js:19`) and `409` retry backoff.
- **Regression Tests**: `backend/test/integration/sessions.test.js`, `frontend/src/__tests__/auth.test.js`.

---

## Debugging Simulation 10: Sentinel Refuses Failover (`-failover-abort-no-good-slave`) and App Stays `503` Forever
- **Classification**: **Confirmed Measured Fault Scenario in Repository** (`RUNBOOKS.md` §4 & `backend/load/failures.js` Scenario 12)
- **Symptoms**: Every backend returns HTTP `503` on `/ready`, all `yjs-update`s return explicit failure errors, and Sentinel logs repeat `-failover-abort-no-good-slave` indefinitely even though two healthy Redis replicas are still running!
- **Possible Causes**:
  1. Redis primary AND all 3 Sentinels died (or partitioned) simultaneously, and Sentinels returned > `14 seconds` (`> 10 × down-after-milliseconds` when `down-after=1000ms`) later while the old primary remained dead (`failures.js` Scenario 12).
  2. Sentinel eligibility rules disqualify replicas whose link-down age exceeds `(time since Sentinel noticed master down) + 10 × down-after-milliseconds`, refusing automatic promotion.
- **Investigation Sequence**:
  1. Run `redis-cli -p <sentinel> SENTINEL replicas mymaster` and inspect `master-link-down-time` / flags (`s_down` / `o_down`).
  2. Check Sentinel logs for `-failover-abort-no-good-slave`.
  3. Check `GET /ready` on all backends (`"redis": "down"`).
- **Relevant Files**: `RUNBOOKS.md` §4, `backend/load/failures.js:43-49`, `backend/src/services/coordination.js:220-260`.
- **Logs / Metrics to Inspect**: Sentinel logs (`-failover-abort-no-good-slave`), backend `/ready` JSON (`coordination: "sentinel"`, `redis: "down"`), `collab_fence_lost_total`.
- **Correct Diagnosis**: Deliberate fail-closed behavior (`RUNBOOKS.md` §4). Because all Sentinels missed the primary outage window, Sentinel cannot prove replica freshness and refuses automatic promotion rather than risking split-brain lock loss.
- **Safe Remediation**: **Restart the old Redis primary** (`RUNBOOKS.md` §4 step 3—its AOF/data directory is intact, replicas re-attach automatically, and backends return `/ready` 200 without code changes). Never bypass `coordination.js` to allow unlocked edits!
- **Regression Tests**: `backend/test/integration/sentinelFailover.test.js`, `backend/load/failures.js` Scenario 12.

---

## Debugging Simulation 11: Unknown Share Role Silently Grants Full Editor Access
- **Classification**: **Confirmed Historical Security Bug Fixed in Repository** (`FINAL_PRODUCT_AUDIT.md` §2 Bug #1; `backend/src/routes/shareRoutes.js:61-67`)
- **Symptoms**: An attacker or buggy client sends `POST /documents/:id/share` with `{ email: "bob@x.test", role: "superadmin" }` or typo `{ role: "viwer" }`, and Bob unexpectedly gains `"editor"` write access!
- **Possible Causes**:
  1. Historical code checked `role === "viewer" ? "viewer" : "editor"` (defaulting *every* unrecognized string to `"editor"`, while omitting `"commenter"` too).
- **Investigation Sequence**:
  1. Read `backend/src/routes/shareRoutes.js:61-88` (`POST /:id/share`) and `PATCH /:id/share/:userId`.
  2. Check `backend/test/roles.test.js` for negative validation tests on unrecognized `role` strings.
- **Relevant Files**: `backend/src/routes/shareRoutes.js:61-93`, `backend/src/models/Document.js:23-26`, `backend/test/roles.test.js`.
- **Logs / Metrics to Inspect**: HTTP response status on `POST /share` with invalid role (`400` vs `200`), persisted `collaborators[].role` in MongoDB.
- **Correct Diagnosis**: Permissive fallback violated **ADR-010 (Fail-Closed Guards)**.
- **Safe Remediation**: Enforce strict allowlist `if (role !== undefined && !["viewer", "commenter", "editor"].includes(role)) return res.status(400)...` in both `POST` and `PATCH` routes (already fixed at `shareRoutes.js:65-67`). Keep `fakeModels` / `roles.test.js` assertions covering typos.
- **Regression Tests**: `backend/test/roles.test.js`, `frontend/src/__tests__/share.test.js`.

---

## Debugging Simulation 12: Dashboard `GET /documents` Spikes Lock Contention Across Unrelated Active Rooms
- **Classification**: **Confirmed Historical Defect Fixed in Repository** (`backend/src/routes/documentRoutes.js:39-42`, "B3 defect")
- **Symptoms**: Whenever Alice refreshes her dashboard (`GET /documents`, showing 2 docs), backend Redis lock traffic and MongoDB `Document.updateOne` writes spike proportionally to *every* unrelated user currently typing across the entire platform (`O(all active rooms)`).
- **Possible Causes**:
  1. `documentRoutes.js` `GET /` previously called `await collab.flushAll()`, acquiring Redis locks and MongoDB fence increments for every active document room on that instance—including documents Alice has zero access to!
- **Investigation Sequence**:
  1. Open `backend/src/routes/documentRoutes.js:35-52`.
  2. Compare `collab.flushAll()` vs `collab.flushFor(ids)` (`collabService.js:352-361`).
  3. Inspect `backend/test/integration/listFlush.test.js`.
- **Relevant Files**: `backend/src/routes/documentRoutes.js:35-48`, `backend/src/services/collabService.js:352-361`, `backend/test/integration/listFlush.test.js`.
- **Logs / Metrics to Inspect**: Redis `SET` lock rate correlated with `GET /documents`, and `histograms.lock_wait_ms.count` per list request (`listFlush.test.js:23`).
- **Correct Diagnosis**: Unscoped `flushAll()` caused `O(all active rooms)` lock amplification per dashboard load (and effectively let one user's dashboard load touch unrelated rooms).
- **Safe Remediation**: Query `visible` doc IDs for `req.user.userId` first and call `await collab.flushFor(ids.map(d => d._id))` (`documentRoutes.js:41-42`), keeping `.select("-content")` (`line 45`).
- **Regression Tests**: `backend/test/integration/listFlush.test.js`, `backend/test/dashboard.test.js`.

---

## Debugging Simulation 13: Login Screen Renders "Welcome to Docs" With Unclickable Blank Area Instead of Google Sign-In Button
- **Classification**: **Confirmed Historical Local Issue (Fallback Banners Already Implemented in `LoginPage.js`)** (`frontend/src/LoginPage.js:103-129`)
- **Symptoms**: Opening `/login` displays the `"Welcome to Docs"` card, divider line, and 3 feature bullets (`Live collaboration with presence`, `Autosave that never loses a word`, `Private by default, shared by invitation`), while either the button slot fails to render a clickable Google Sign-In button or shows one of `LoginPage.js`'s built-in diagnostic notices (`"unconfigured"`, `"failed"`, or `"blocked"`).
- **Possible Causes**:
  1. `REACT_APP_GOOGLE_CLIENT_ID` is empty, missing from `frontend/.env` (triggering `state === "unconfigured"` alert in `LoginPage.js:124-128`), or `.env` was edited without restarting CRA dev server.
  2. Browser ad-blocker / Brave Shields / strict privacy filter blocked `https://accounts.google.com/gsi/client` or Google One Tap iframe (triggering `state === "failed"` at `line 106` or `state === "blocked"` at `line 115`).
  3. Origin mismatch (`http://localhost:3001` vs Google Cloud Console Authorized JavaScript Origins).
  4. Backend `GOOGLE_CLIENT_ID` unset or mismatched (`authRoutes.js:35` answers `503` on sign-in submit).
- **Investigation Sequence**:
  1. Inspect which `LoginPage.js` notice rendered (`unconfigured`, `failed`, or `blocked`) and check Browser DevTools → Console & Network for `https://accounts.google.com/gsi/client` or `[GSI_LOGGER]: The given origin is not allowed...`.
  2. Check `REACT_APP_GOOGLE_CLIENT_ID` in `frontend/.env` and matching `GOOGLE_CLIENT_ID` in `backend/.env`.
  3. Test temporarily disabling browser content blockers / Brave Shields for `localhost`.
- **Relevant Files**: `frontend/src/LoginPage.js:14-68,103-129`, `frontend/public/index.html`, `backend/src/routes/authRoutes.js:22-46`, `frontend/nginx.conf`.
- **Logs / Metrics to Inspect**: Browser DevTools Console `[GSI_LOGGER]`, Network status on `accounts.google.com/gsi/*`, and `POST /auth/nonce` (`authRoutes.js:22`).
- **Correct Diagnosis**: Google Identity Services (`accounts.google.com/gsi/client`) cannot initialize or mount its button cleanly due to missing `REACT_APP_GOOGLE_CLIENT_ID`, blocked third-party GSI script, or un-whitelisted origin; `LoginPage.js:106-128` already surfaces explicit diagnostic UI for all three failure states (`failed`, `blocked`, `unconfigured`).
- **Safe Remediation**: Configure matching `REACT_APP_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_ID` in `.env`, whitelist `http://localhost:3001` (and `:8080`) in Google Cloud Console Authorized JavaScript Origins, disable restrictive blockers on localhost, and restart CRA dev server after editing `.env`.
- **Regression Tests**: Manual smoke with valid `.env`, `backend/test/integration/googleAuth.test.js` (token verification path), plus `e2e-server.js` verification.

---

## Debugging Simulation 14: Server Fails Startup Check With `version.unique_index_missing` Warning (or Duplicate Key Errors on `Version`)
- **Classification**: **Confirmed Migration Failure Mode Documented in Repository** (`Version.js:38-41`, `backend/src/server.js:188-194`, `migrate-version-index.js`)
- **Symptoms**: Startup logs `version.unique_index_missing`, `/metrics` shows `ode_version_unique_index 0`, and creating/restoring versions risks duplicate `versionNumber` collisions until fixed.
- **Possible Causes**:
  1. Database still contains historical duplicate `(documentId, versionNumber)` rows written prior to atomic counter allocation.
  2. `Version.init()` failed silently when attempting to create `documentId_1_versionNumber_1` unique index, catching `.catch(() => {})` at `backend/src/server.js:190` and flagging `version_unique_index = 0`.
- **Investigation Sequence**:
  1. Check `GET /metrics` (`gauges.version_unique_index === 0`) and startup log `version.unique_index_missing`.
  2. Run read-only audit: `cd backend && node scripts/migrate-version-index.js` (check exit code `2` & duplicate group count).
- **Relevant Files**: `backend/src/models/Version.js:38-41`, `backend/src/server.js:188-197`, `backend/scripts/migrate-version-index.js`, `backend/test/integration/versionIndex.test.js`.
- **Logs / Metrics to Inspect**: `version.unique_index_missing`, `gauges.version_unique_index`.
- **Correct Diagnosis**: Duplicate `(documentId, versionNumber)` tuples block unique index creation on MongoDB until cleanly renumbered.
- **Safe Remediation**: Run `cd backend && node scripts/migrate-version-index.js --apply --renumber` (preserving immutable `content`, saving `originalVersionNumber`, recording `versionmigrationlog` for `--rollback`), then restart or verify `version_unique_index === 1`.
- **Regression Tests**: `backend/test/integration/versionIndex.test.js`.

---

## Debugging Simulation 15: Socket Connection Exhausts Rate Bucket or Rejects Updates With `code: "rate"`
- **Classification**: **Hypothetical Load/Config Simulation** (`collaborationSocket.js:53-71,330-335`, `collabSession.js:146,151-158`)
- **Symptoms**: Multiple users behind a shared corporate NAT suddenly get `rate_limited` errors when opening tabs, OR rapid paste/formatting triggers `"Too many changes at once"` retries silently without saving immediately.
- **Possible Causes**:
  1. Behind Nginx/LB, `TRUST_PROXY` was left unset (`0`), causing `clientAddress(socket.request)` to key *all* users onto Nginx's single container IP and trip `SOCKET_CONNECT_BURST` (`60`) / `SOCKET_CONNECT_PER_SEC` (`2`) (`RUNBOOKS.md` §10).
  2. Single user generated burst exceeding `bucketsFor(socket).update` rate limit, returning `{ ok: false, code: "rate", retryAfterMs }`.
- **Investigation Sequence**:
  1. Check `backend` logs for `socket.rate_limited` (`kind: "connect"` vs `kind: "update"`) and inspect logged `address`.
  2. Check `TRUST_PROXY` env var against number of upstream proxy hops (`docker-compose.yml` = `1`).
  3. Inspect `collabSession.js:146-158` to verify client handles `code: "rate"` with `quiet = true` backoff retry (`Math.max(500, retryAfterMs)`).
- **Relevant Files**: `backend/src/sockets/collaborationSocket.js:53-71,330-335`, `backend/src/utils/clientAddress.js`, `backend/src/utils/tokenBucket.js`, `RUNBOOKS.md` §10.
- **Logs / Metrics to Inspect**: `socket.rate_limited`, `socket_rate_limited_total`.
- **Correct Diagnosis**: If `address` is always `172.x.x.x` (proxy IP) in `socket.rate_limited`, `TRUST_PROXY` is misconfigured (`0`), collapsing all client rate buckets onto one IP. If `kind: "update"` fires legitimately on huge rapid edits, `CollabSession` automatically retries quietly after `retryAfterMs`.
- **Safe Remediation**: Set `TRUST_PROXY=1` (matching Nginx proxy hop count, never blindly arbitrary), verify `clientAddress.js` extracts the real client IP, and avoid disabling per-socket `TokenBucket` limits.
- **Regression Tests**: `backend/test/security.test.js`, `backend/test/observability.test.js`.

---

# PART 5 — ARCHITECTURE INTERVIEW SIMULATION (10 MOCK INTERVIEWS)

Practice delivering structured, senior-level verbal answers using ODE's exact verified architecture. Progress from **Mock 1 (Foundational Full-Stack)** up to **Mock 10 (Principal Distributed Systems & Security)**.

---

## Mock Interview 1 (Level: Mid-Level Full-Stack) — React + Quill State Isolation
- **Interviewer Question**: *"In a collaborative rich-text editor built with React, why don't you store the document body in React component state (`useState`) and update Quill cleanly on every re-render?"*
- **Expected Answer**:
  - Quill manages its own imperative DOM inside `.ql-editor` and native toolbar pickers (`ql-color`, `ql-header`, `ql-align`). Storing keystrokes in React `useState` would either lag behind fast typing or wipe DOM selection/caret state during Virtual DOM reconciliation.
  - Instead, ODE decouples text mutations completely from React: Quill speaks directly to `Y.Text` via `bindQuill()` (`frontend/src/lib/yQuill.js`, `53` lines) using an explicit `BINDING` transaction origin flag.
  - Furthermore, `EditorToolbar.js` (`lines 1-57`) is wrapped in `React.memo` with zero reactive state props so typing, presence cursor updates, or comment panel switches never cause React to overwrite Quill's generated picker DOM. React only owns surrounding chrome: toolbar toggle, status pill (`EditorStatus`), word count (derived throttled), sidebar panels, and dialogs.
- **Follow-Up Questions**:
  1. How does `EditorToolbar.js` handle selection highlighting (`bold` button active state) if React never re-renders it?
  2. How does ODE highlight Find & Replace matches without triggering infinite `text-change` → Yjs broadcast loops?
- **Deeper Technical Probing**:
  - Trace `quill.updateContents({ ops: event.delta }, "api")` (`yQuill.js:30`) vs `source === "silent"` (`line 23`) and explain what breaks if `"api"` were passed without `applying = true`.
  - Explain how `rangeHighlight.js` uses `CSS.highlights` (`CSS Custom Highlight API`) instead of `quill.formatText`.
- **Common Mistakes**:
  - Saying React controls Quill as a `<textarea value={text} />`.
  - Forgetting `React.memo` on `EditorToolbar.js` (Invariant #7).
- **Evaluation Rubric**:
  - **Strong**: Explains DOM ownership boundary, `yQuill.js` `BINDING` + `applying` re-entrancy guards, `React.memo` toolbar isolation, and `CSS.highlights` non-mutating search overlays.
  - **Borderline**: Mentions performance generally without knowing how Quill's picker DOM or `yQuill` origin guards work.

---

## Mock Interview 2 (Level: Mid-to-Senior) — Auth, In-Memory JWTs & CSRF Protection
- **Interviewer Question**: *"Why didn't ODE just save a 7-day JWT in `localStorage`? Walk me through your session design and what happens when a user hits Logout."*
- **Expected Answer**:
  - A long-lived token in `localStorage` can be read trivially by any XSS payload or third-party script and cannot be immediately revoked before expiration.
  - Under **ADR-006**, ODE keeps the short-lived `15-minute` (`900 s`) access JWT strictly in JS module RAM (`liveToken` in `frontend/src/lib/api.js`), clearing automatically when the tab closes.
  - Session continuity lives in an `HttpOnly`, `Path=/auth`, `SameSite=Lax` (prefixed `__Secure-ode_rt` in prod/HTTPS) refresh cookie backed by SHA-256 hashes in MongoDB `Session` (`sessions.js`).
  - Cookie endpoints (`/auth/refresh`, `/auth/logout`) require custom header `X-ODE-CSRF: 1` (forcing CORS preflight checks) plus strict `Origin` allowlist checks (`csrfOk()`).
  - On Logout (`POST /auth/logout`), ODE: (1) clears the cookie, (2) deletes MongoDB `Session` rows (`endAll`), (3) increments `User.tokenVersion` so `middleware/auth.js` fails live access tokens immediately, and (4) calls `io.endUserSessions(userId)` across instances via `@socket.io/redis-adapter`.
- **Follow-Up Questions**:
  1. How does `api()` handle a `401` on a routine API call without breaking the user's flow?
  2. Why does `TextEditor.js` pass `auth: (cb) => cb({ token: getLiveToken() || token })` as a function to `io()`?
- **Deeper Technical Probing**:
  - Walk through `sessions.js:54-61` contrasting `REFRESH_GRACE_MS` (`10 s`, returns `"race"` `409` so concurrent tabs don't log each other out) vs expired grace `prevHash` replay (theft detection deletes the whole `Session`).
  - Why is `Cross-Origin-Opener-Policy` set to `same-origin-allow-popups` in `security-headers.inc` instead of `same-origin`?
- **Common Mistakes**:
  - Claiming JWTs alone allow immediate logout without checking `tokenVersion`/`Session` in `auth.js`.
  - Suggesting `COOKIE_SAMESITE=none` without `TLS_TERMINATED=1` (fails `backend/src/config/production.js:14`).
- **Evaluation Rubric**:
  - **Strong**: Connects XSS, CSRF, multi-tab race grace, theft detection, and 3-layer instant logout cleanly.
  - **Borderline**: Explains HttpOnly cookies accurately but misses multi-tab rotation race or Socket.IO dynamic `auth` callback.

---

## Mock Interview 3 (Level: Senior) — Yjs CRDT vs. Operational Transformation (Where Each Is Used!)
- **Interviewer Question**: *"Does ODE use CRDTs or Operational Transformation? Wait—I noticed `delta.transform()` inside `drafts.js`! Why are BOTH in the codebase?"*
- **Expected Answer**:
  - Real-time active collaboration uses **Yjs CRDT (`Y.Text`)** (`collabSession.js`, `yQuill.js`, `collabService.js`). Every active peer holds vector clocks and causal character IDs, enabling decentralized, commutative merging across browser reconnects and Redis retries without central transform servers. Because `Y.Text` natively consumes/produces Quill Deltas, `yQuill.js` is only `53` lines.
  - However, when a tab closes completely while offline, persisting full binary Yjs `Y.Doc` structures + tombstones cleanly in `localStorage` is brittle across epoch resets/restores. Instead, `drafts.js` saves plain JSON Quill Deltas (`content` + last server-confirmed `baseContent`).
  - When that browser reopens after peers moved the server forward (`classifyDraft()` returns `kind: "stale", reason: "newer-server"`), there is no common CRDT state vector for that stale JSON draft—so `rebaseDraft()` (`drafts.js:128-133`) runs 3-way **Operational Transformation** (`mine = base.diff(draft)`, `theirs = base.diff(current)`, `theirs.transform(mine, true)`), injects the transformed Delta onto the live fresh `Y.Doc` via `quill.updateContents(..., "user")` after saving a safety checkpoint, and lets Yjs distribute the merged result.
- **Follow-Up Questions**:
  1. When is 3-way OT recovery deliberately disabled in `RecoveryDialog`?
  2. How does ODE bound Yjs tombstone growth over long-lived documents?
- **Deeper Technical Probing**:
  - Explain why `MAX_BASE_LENGTH = 200000` (`TextEditor.js:59`) and `MAX_BASE_CHARS = 1_000_000` (`drafts.js:14`) exist and how `canonical()` FNV-1a hashing avoids false `"stale"` warnings.
  - Explain `Y.mergeUpdates` compaction at `COLLAB_COMPACT_EVERY = 100` (`collabService.js:161`).
- **Common Mistakes**:
  - Claiming ODE uses OT for live keystrokes or Yjs CRDT inside `localStorage` drafts.
- **Evaluation Rubric**:
  - **Strong**: Clearly separates live CRDT (`Y.Text`) from closed-tab JSON draft 3-way OT (`rebaseDraft`), including post-restore (`reason: "restored"`) and large-doc fallback guards.

---

## Mock Interview 4 (Level: Senior) — Durable Persistence vs. Lazy Materialization
- **Interviewer Question**: *"Writing JSON snapshots on every keystroke hurts MongoDB performance, but batching only in Node RAM loses edits on crash. How does ODE solve both without dropping edits or serving stale reads?"*
- **Expected Answer**:
  - Under **ADR-002**, every acknowledged client update (`30 ms` batched in `CollabSession`) is immediately appended as a small binary `CollabUpdate` row with `{ w: "majority" }` **before** returning `{ ok: true }` ACK or relaying to peers (`Invariant #2`). Nothing acknowledged can ever vanish in RAM.
  - Rebuilding the full Quill Delta `Document.content` JSON (`wordCount`, `snippet`) is decoupled onto a `1000 ms` debounced timer (`scheduleMaterialize()` → `materialize()`).
  - Because `Document` tracks `collabMaterializedSeq` vs latest `CollabUpdate.seq`, any path that needs the exact up-to-date materialized view—`withDocumentAccess("read")` (loading, exporting PDF/DOCX/MD), `documentRoutes` `GET /documents` (using caller-scoped `collab.flushFor(ids)`), or `versionRoutes` restore (`flushLocked`)—calls `flushInner()`, folds un-materialized updates immediately under lock, and reads fresh state.
- **Follow-Up Questions**:
  1. Why was `collab.flushAll()` replaced by `collab.flushFor(ids)` on `GET /documents`?
  2. What happens on `SIGTERM` during rolling restart?
- **Deeper Technical Probing**:
  - Trace `compactLocked()` (`collabService.js:161`) and explain why crashing between inserting the merged `CollabUpdate` row and deleting the old `100` rows is safe.
  - Explain why `db.js` explicitly enforces `{ w: "majority", journal: true, readConcernLevel: "majority" }` instead of trusting driver defaults.
- **Common Mistakes**:
  - Saying `materialize()` runs once every second *instead of* writing to MongoDB on keystrokes (keystrokes still write majority-committed `CollabUpdate` rows synchronously before ACK!).

---

## Mock Interview 5 (Level: Senior Distributed Systems) — Distributed Locking & Durable Fencing Tokens
- **Interviewer Question**: *"Suppose we already use Redis `SET NX PX 15000` with unique owner tokens and Lua compare-and-delete. Why isn't Redis alone safe enough, and how does ODE guarantee split-brain correctness?"*
- **Expected Answer**:
  - Two real failures break pure Redis leases: (1) A Node worker wins the lock, then suffers a `16 s` OS pause / GC stop (`ODE_FREEZE` simulates this via `SIGSTOP`); the Redis `15 s` TTL expires, Worker B wins the new lock, and Worker A wakes up still thinking it holds the lock (`split-brain`). (2) Redis Sentinel replication is asynchronous (`failures.js` / `sentinelPremise.test.js`); a promoted Redis replica can lose an acknowledged lock key and grant the same lock again.
  - ODE's `fencing.js` makes MongoDB `Document.collabFence` (`$inc` with `w: "majority"`) the **durable authority**, propagated via `AsyncLocalStorage` (`lockContext.js`):
    1. Immediately after winning Redis `ode:lock:<docId>`, `withRemote()` increments `collabFence` in MongoDB (`fencing.acquire`) and runs the callback inside `lockContext.run`.
    2. `assertHolder` executes `$max: { collabHeadSeq: seq }` conditioned on `{ _id, collabFence: myFence, restoreCount: epoch }`—first as a fast `{ w: 1 }` *claim* before inserting `CollabUpdate`, and then as a `{ w: "majority" }` *commit* before acknowledging `{ ok: true }`.
    3. Any stale worker sees `matchedCount !== 1` (`FenceLostError`) cleanly.
    4. Even at the log layer, `CollabUpdate`'s partial unique index `{ documentId, epoch, seq }` physically blocks two writers from both storing sequence number `seq N`.
- **Follow-Up Questions**:
  1. Why is the pre-insert claim `w: 1` while the post-insert commit is `w: "majority"` (`fencing.js:78-81`)?
  2. What happens if Redis itself dies—does ODE fall back to local locks?
- **Deeper Technical Probing**:
  - Explain how `lockContext.js` handles nested `withLock(docA, () => withLock(docB, ...))` using `new Map(parent || [])`.
  - Trace `discardDeadEpochRow()` in `collabService.js:217` + `collaborationSocket.js:357` when a `FENCE_LOST` occurs after `CollabUpdate.create` succeeded.
- **Common Mistakes**:
  - Claiming Redlock eliminates the need for server-side fencing tokens (it does not protect against paused holders).
  - Guessing ODE degrades to unlocked mode when Redis is down (ODE explicitly fails closed!).

---

## Mock Interview 6 (Level: Senior) — Epoch Transitions & Version Restoration
- **Interviewer Question**: *"Why can't restoring Version 2 just apply an inverse Delta onto the existing `Y.Doc`? Walk through how ODE handles restores while offline peers exist."*
- **Expected Answer**:
  - If you apply an inverse Delta to an existing `Y.Doc` in the same CRDT space, an offline browser waking up later with unpushed edits made against characters deleted in v2 can still merge cleanly into live `Y.Doc` state—either corrupting semantics around restored passages or silently resurrecting removed structure.
  - Under **ADR-005**, `Document.restoreCount` acts as a monotonic **Collaboration Epoch**:
    1. Under `withLock(docId)`, `versionRoutes.js` flushes pending updates (`flushLocked`), checks optional `expectedRestoreCount`, writes a `"pre-restore"` auto-snapshot so nothing is lost, and calls `fencing.guardedUpdate` (`versionRoutes.js:180`) to set restored `content`, `$inc: { restoreCount: 1 }`, and create a `Version(kind: "restore")`.
    2. `collabService.startEpochLocked` (`line 375`) drops all `< newEpoch` `CollabUpdate` rows (pre-restore text is safely in `Version`); on first `loadRoom()` in the new epoch (`collabService.js:106`), the server seeds `seq = 1` and updates `collabMaterializedSeq: 1`.
    3. Server broadcasts `"document-restored"`; online peers call `CollabSession.reset(newEpoch)` (incrementing `this.generation` to ignore stale ACKs, destroying the old `Y.Doc`, building a new one).
    4. Offline peers returning later fail `epoch !== currentEpoch` (`code: "stale"`), preserve unsaved local edits as an `ode_draft_v1` entry with `reason: "restored"`, and require explicit user confirmation before overwriting.
- **Follow-Up Questions**:
  1. What happens to anchored comments whose character IDs lived inside the destroyed pre-restore `Y.Doc`?
  2. Why does `VersionSchema` enforce a compound unique index `{ documentId: 1, versionNumber: 1 }` and need `migrate-version-index.js`?
- **Deeper Technical Probing**:
  - Trace `resolveComments()` + `findQuote()` + `\uFFFC` (`collabService.js:471-528`) silently upgrading valid quotes to fresh-epoch `Y.RelativePosition`s vs marking deleted text `orphaned: true`.
- **Common Mistakes**:
  - Forgetting `generation += 1` inside `CollabSession.reset()` (stale epoch ACKs corrupting new epoch idle tracking).

---

## Mock Interview 7 (Level: Senior Security & Containers) — Hardening HTML-to-PDF Export
- **Interviewer Question**: *"Rendering rich user documents via Chromium is notorious for SSRF and RCE bugs. How does ODE isolate PDF export from the rest of your infrastructure?"*
- **Expected Answer**:
  - Under **ADR-007**, production images strip Puppeteer/Chromium out of `backend/Dockerfile` completely, placing rendering in `ode-renderer` behind `render-proxy` (`pdfService.js` → `deploy/nginx-render-proxy.conf` → `renderer/server.js`):
    1. **Auth & Flush**: `exportRoutes.js` runs `[requireAuth, withDocumentAccess("read")]` first so strangers get `404` and live edits flush first.
    2. **Sanitization**: `deltaConverters.js` escapes HTML (`escapeHtml`), checks color/alignment formats, and restricts links via `safeUrl`; `pdfService.buildHtml` strips external `http(s)` image URLs so Chromium never fires outbound image requests.
    3. **Container Network Isolation**: `docker-compose.yml` places `renderer` on `internal: true` with `gateway_mode_ipv4: isolated` (zero internet or internal Mongo/Redis reachability), `read_only: true` root filesystem, `cap_drop: [ALL]`, non-root user.
    4. **Browser Lockdown**: `pdfRenderCore.js` sets `page.setJavaScriptEnabled(false)`, enables request interception blocking everything except `data:`, and attempts `unshare -n` (`PDF_NETNS=auto|require`) on hosts with kernel support.
    5. **Validation & Backpressure**: Bounded concurrency (`PDF_CONCURRENCY=2`, `PDF_QUEUE=6` → HTTP `503` `Retry-After: 5`), `redirect: "error"`, HTTP `200`, `application/pdf`, `<= 50 MB`, and `%PDF-` magic header check.
- **Follow-Up Questions**:
  1. If `cap_drop: [ALL]` disables `unshare -n` inside Compose, why doesn't `renderer` crash?
  2. Why is `doc` passed cleanly to `deltaConverters.js` while also using `safeFilename`?
- **Deeper Technical Probing**:
  - Explain why `FINAL_PRODUCT_AUDIT.md` §6 explicitly noted containerized `ode-renderer` as UNTESTED externally compared to local Chrome in sandbox.
- **Common Mistakes**:
  - Thinking `pdfRenderCore.js` sanitization relies solely on `<script>` regex stripping instead of full `setJavaScriptEnabled(false)` + network isolation + HTML escaping.

---

## Mock Interview 8 (Level: Senior Systems) — Comment Anchoring & Embed Index Alignment
- **Interviewer Question**: *"Why didn't ODE store `{ index: 120, length: 15 }` in MongoDB to highlight comments? When does offset storage still fail even if you use `Y.RelativePosition`?"*
- **Expected Answer**:
  - Static integer offsets corrupt instantaneously during concurrent edits: if Peer A inserts `10` characters at index `0`, Peer B's comment at `{ index: 120, length: 15 }` highlights the wrong words.
  - `commentAnchor.js` uses `Y.createRelativePositionFromTypeIndex` (`start` `assoc = 0` sticking to the first selected character; `end` `assoc = -1` sticking to the last selected character) serialized in base64 inside `Comment.anchor` alongside `epoch`, fallback `position`, and `quote`. Concurrent inserts/deletes automatically translate relative IDs to exact local indices via `withLivePositions()`.
  - **The subtle failure mode**: When documents contain images (`{ insert: { image: ... } }`), Quill and `Y.Text` count each image as `1` index position, whereas `ytext.toString()` skips non-string embeds! Without alignment, quote-matching (`findQuote`) and fallback index resolution shift off by `-1` per preceding image. Backend `indexText()` (`collabService.js:450`) maps every non-string embed to `"\uFFFC"` (`EMBED`), and frontend `indexedText()` (`rangeHighlight.js:13`) maps them to `"\u0000"`, keeping `1:1` slot parity (note browser comment creation at `TextEditor.js:825` extracts `quote` via `q.getText()`, whereas server `anchorForRange` at `collabService.js:466` uses `indexText()`).
- **Follow-Up Questions**:
  1. Why does `start` use `assoc = 0` while `end` uses `assoc = -1`?
  2. What happens to `anchor` when `restoreCount` bumps during a document restore?
- **Deeper Technical Probing**:
  - Trace what happens if someone deletes half of a commented sentence vs the *entire* commented sentence (`e.index <= s.index` → `orphaned: true`).
- **Common Mistakes**:
  - Confusing Yjs `assoc = 0` / `-1` direction or forgetting `U+FFFC` embed width parity.

---

## Mock Interview 9 (Level: Staff / Principal) — High Availability, Sentinel Traps & Testing Determinism
- **Interviewer Question**: *"You tested Redis Sentinel failover and MongoDB replica-set crashes in this codebase. Walk me through a surprising distributed failure mode you discovered in Sentinel and how your chaos tests make split-brain deterministic."*
- **Expected Answer**:
  - **Sentinel Trap (`failures.js` Scenario 12 & `RUNBOOKS.md` §4)**: If the Redis primary *and* all 3 Sentinels go down simultaneously (e.g., power/rack blip) and Sentinels recover after `14 s` (`> 10 × down-after-milliseconds`), Sentinel calculates `(time since master down) + 10 × down-after` and disqualifies every replica (`-failover-abort-no-good-slave`). It refuses to promote forever! Because ODE is **fail-closed**, `/ready` stays `503` and zero split-brain locks are minted; recovery is cleanly restarting the old Redis primary so replicas re-sync.
  - **Deterministic Chaos Testing**: Sleeping arbitrary milliseconds (`sleep(16000)`) in unit/integration tests makes split-brain races flaky. Instead, ODE injects `freeze-hook.js` (`ODE_FREEZE=1`): when a test drops `freezeFlag`, Worker 0 executes `SIGSTOP` (`procState === "T"`) *deterministically inside the critical locked section* after winning the Redis lease and writing halfway, allowing Worker 1 to expire the Redis lease, increment `collabFence`, and prove Worker 0 fails fencing on `SIGCONT` / `SIGKILL` (`fencing.test.js`, `failures.js` Scenario 2).
- **Follow-Up Questions**:
  1. Contrast what `fakeModels.js` unit tests missed compared to real `mongod` integration tests (`Comment` bug #2 & `Version` index).
  2. Why is `REDIS_URL` completely absent from `RUNBOOKS.md` §7 backup/restore procedure?
- **Deeper Technical Probing**:
  - Walk through `FINAL_PRODUCT_AUDIT.md` §6's explicit distinction between process-level verification (`18` integration suites + chaos benchmarks) vs externally untested Docker/HA/TLS boundaries.
- **Common Mistakes**:
  - Claiming all Docker HA production deployments are verified when `FINAL_PRODUCT_AUDIT.md` explicitly states Docker images/HA containers remain `UNTESTED` externally.

---

## Mock Interview 10 (Level: Principal Architect) — Scaling Beyond ODE's Current Limits
- **Interviewer Question**: *"Honest engineering question: Where are the architectural bottlenecks in ODE today, and how would you redesign them if usage scaled 50× tomorrow?"*
- **Expected Answer** (citing verified constraints):
  1. **Single-Document Write Serialization (`coordination.withLock`)**: Currently *every* `30 ms` client batch acquires a Redis lock + MongoDB `collabFence` `$inc` + `assertHolder` claim/commit + `CollabUpdate.create`. At high concurrency on one hot document (`200+` concurrent editors), MongoDB lock/fence round-trips cap single-document throughput. **Evolution**: Route each hot document via consistent hashing to a sticky single-writer instance holding a renewable lease + monotonic epoch token in memory, performing group commits (`Y.mergeUpdates` across N clients every 50 ms) under one fence check.
  2. **MongoDB 16 MB BSON Limit for Inline Base64 Images (`Document.content`, `Version.content`, `CollabUpdate`)**: Images up to `2.5 MB` (`MAX_IMAGE_BYTES`) sit inline as base64 data URLs inside Deltas—multiple images + immutable `Version` snapshots duplicate megabytes rapidly. **Evolution**: Externalize uploaded images into authenticated content-addressed object storage (S3/MinIO) referenced by internal asset IDs resolved safely only at API/render boundaries (preserving `ode-renderer` zero-egress guarantees).
  3. **Synchronous UI Diffing & Socket.IO WebSocket-Only Assumption**: `diffService` has a `2M`-char / `4 s` budget on backend; big documents also skip client `ackedContentRef` above `200k` chars (`MAX_BASE_LENGTH`). Moving client diffs to a Web Worker and offering optional polling + sticky `ip_hash` fallback (`ADR-008` reconsideration) for locked-down corporate proxies addresses enterprise environments.
- **Follow-Up Questions**:
  1. How do you migrate existing inline base64 documents to S3 without breaking immutable `Version` history?
  2. If you move to sticky document leaders, how do you still maintain `Invariant #2` (never ACK before majority persistence)?
- **Deeper Technical Probing**:
  - Design dual-read compatibility (`data:image/...` legacy Deltas alongside `asset://sha256` references) and verify CSP (`gen-csp.js`) + `deltaConverters.js` escaping impact.
- **Common Mistakes**:
  - Proposing caching keystrokes only in Redis (breaks zero-data-loss guarantee) or exposing public S3 URLs directly to Chromium `ode-renderer` (breaks SSRF/network isolation).
- **Evaluation Rubric**:
  - **Strong**: Pinpoints real bottlenecks verified in ODE (`withLock` per batch, 16 MB inline base64 images, 200k `MAX_BASE_LENGTH`, WS-only assumption), preserves all 8 Invariants during evolution.

---

# PART 6 — BUILD YOUR OWN MENTAL MODEL

Every topic below trains your ability to bridge **high-level intuition → visual mental model → exact ODE implementation → active recall exercise**. Complete each sketch/fill-in exercise on paper before checking the referenced handbook chapter or source file.

---

## Mental Model 1: Real-Time Collaboration Flow (Keystroke to Peer Screen)

1. **Simple Intuition**: Typing in a Google Doc feels instantaneous because your browser paints your keystroke locally first (`0 ms`), waits briefly (`30 ms`) to bundle fast bursts into one binary packet, asks the server to save it durably, and *only after* MongoDB confirms persistence do collaborators get the packet and your pill flips to `"Saved"`.
2. **Real-World Analogy**: Imagine two architects updating blueprints with carbon paper. You sketch in pencil immediately on your desk, drop a stamped photocopy in the certified courthouse mailbox every moment, and once the clerk stamps your receipt (`w: "majority"`), the clerk mails copies to everyone else's desk.
3. **Reference Architecture Diagram**:

   ![Real-Time Collaboration Pipeline](docs/engineering-handbook/diagrams/rendered/06-realtime-collab-pipeline.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Quill ("user") ─▶ yQuill (BINDING origin) ─▶ Y.Doc ─▶ CollabSession outbox (30ms)
                                                               │
                                                        emit("yjs-update")
                                                               ▼
   Peer Quill ◀── Redis Adapter ◀── ACK {ok:true} ◀── Mongo CollabUpdate (w:"majority")
   ```
5. **Exact ODE Anchors**: `yQuill.js:22-34` (`BINDING`), `collabSession.js:109-148` (`BATCH_MS = 30`), `collaborationSocket.js:326-367`, `collabService.js:235-320`.
6. **Active Mastery Exercise**:
   - Close your IDE and draw the exact loop guard stopping `onY` from echoing back to `onQuill`, and mark **which exact line** waits for `{ w: "majority" }` before sending either the ACK or the peer broadcast.

---

## Mental Model 2: CRDT Merging (Live) vs. 3-Way OT Recovery (Offline Closed Tab)

1. **Simple Intuition**: While your browser tab stays open, Yjs (`Y.Text`) speaks algebraic CRDT math where every character has a globally unique ID, so concurrent offline edits merge cleanly in any order. Once you **close the tab** offline, storing binary Yjs snapshots safely across reloads/restores isn't assumed—so ODE saves plain JSON text in `localStorage` and falls back to 3-way Operational Transformation (`rebaseDraft`) when the server changed behind your back.
2. **Real-World Analogy**: Live tabs carry GPS trackers on every word (CRDT). A closed-tab backup is just a printed photocopy (`draft.content`) plus yesterday's original copy (`baseContent`): if colleagues rewrote paragraph 1 while your laptop was off, you diff your edits against yesterday's original (`mine`), diff their edits (`theirs`), and shift your edits onto theirs (`theirs.transform(mine)`).
3. **Reference Diagram**:

   ![Offline Sync and 3-Way Recovery Flow](docs/engineering-handbook/diagrams/rendered/08-offline-sync-and-recovery.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Live Tab Offline:  Y.Doc keeps ops ─▶ Reconnect ─▶ yjs-sync (stateVector diff) ─▶ Auto-merge
   Closed Tab Draft:  localStorage {content, baseHash, baseContent, epoch}
                        ├─ server hash == baseHash       ─▶ "recover" (safe replace)
                        ├─ server epoch != draft.epoch   ─▶ "stale: restored" (safety checkpoint + warning)
                        └─ server moved (same epoch)     ─▶ "stale: newer-server" ─▶ rebaseDraft OT merge
   ```
5. **Exact ODE Anchors**: `drafts.js:85-133` (`hashContent`, `classifyDraft`, `rebaseDraft`), `TextEditor.js:58-62` (`MAX_HASH_LENGTH = 500000`, `MAX_BASE_LENGTH = 200000`), `RecoveryDialog.js`.
6. **Active Mastery Exercise**:
   - Trace why `theirs.transform(mine, true)` takes `true` (`priority`) and explain what happens in `RecoveryDialog` if a 300k-character doc exceeds `MAX_BASE_LENGTH` (`200k`).

---

## Mental Model 3: Advisory Redis Leases + Durable MongoDB Fencing

1. **Simple Intuition**: A fast Redis lock prevents two backend workers from colliding in normal operation—like putting a `"Room Occupied"` sign on the door. But if Worker 1 freezes for 20 seconds (`SIGSTOP`/GC), the `15 s` door sign falls off and Worker 2 walks in. ODE's MongoDB `collabFence` counter is like changing the deadbolt lock every time someone enters: when Worker 1 wakes up, its old key simply fails to open the door.
2. **Real-World Analogy**: Hotel keycard encoder (`collabFence` monotonically increases `1 → 2 → 3`). Guest A checked in with card `#1`. Guest B checked in cleanly after timeout and received card `#2`. The door reader (`Document.findOneAndUpdate({ collabFence: mine })`) instantly rejects Guest A's old `#1` card!
3. **Reference Diagram**:

   ![Fencing and Distributed Lock Flow](docs/engineering-handbook/diagrams/rendered/07-fencing-and-lock-flow.png)

4. **Simplified ASCII Mental Model**:
   ```text
   withLock(docId):
     Redis SET ode:lock:<docId> token NX PX 15000   (fail-closed if Redis down!)
       └─▶ MongoDB $inc collabFence (w:"majority") ─▶ AsyncLocalStorage.run(docId, fence)
             ├─ assertHolder claim (w:1)           ─▶ check fence & epoch before log insert
             ├─ CollabUpdate.create (unique {docId, epoch, seq}, w:"majority")
             └─ assertHolder commit (w:"majority") ─▶ refuse ACK if deposed primary/stale fence!
   ```
5. **Exact ODE Anchors**: `coordination.js:47-128`, `lockContext.js:15-30`, `fencing.js:36-103`, `CollabUpdate.js:27`.
6. **Active Mastery Exercise**:
   - Without opening `fencing.js`, explain why `claim` uses `{ w: 1 }` while `acquire` and `commit` use `{ w: "majority" }`, and why `CollabUpdate` needs *both* `{ documentId, epoch, seq }` unique index AND `collabFence`.

---

## Mental Model 4: Append-Only Write-Ahead Log (`CollabUpdate`) + Materialized View (`Document.content`)

1. **Simple Intuition**: Updating a massive `Document.content` JSON blob on every keystroke doesn't scale. Instead, ODE appends tiny binary Yjs deltas to `CollabUpdate` (`w: "majority"`), acknowledges immediately, and lazily folds them into `Document.content` every `1000 ms`—or synchronously (`flush`) right before someone reads, exports, or restores the document.
2. **Real-World Analogy**: Bank ledger (`CollabUpdate` transactions) vs printed account balance (`Document.content`). Every swipe immediately appends a tamper-proof ledger line; the cached balance updates once a second—but whenever you print an official statement (`GET /documents/:id` or `GET /export/:id/pdf`), the teller replays any un-posted ledger lines first (`collab.flush()`).
3. **Reference Diagram**:

   ![System Architecture Overview](docs/engineering-handbook/diagrams/rendered/01-system-architecture.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Write path:  keystroke ─▶ CollabUpdate(seq N) ─▶ ACK ─▶ debounce 1000ms ─▶ Document.content + collabMaterializedSeq=N
   Compaction:  count >= 100 ─▶ Y.mergeUpdates ─▶ insert compacted row ─▶ delete old rows
   Read/Export: withDocumentAccess("read") ─▶ authz FIRST ─▶ collab.flush(id) ─▶ Document.content is current!
   Dashboard:   GET /documents ─▶ find(visible) ─▶ collab.flushFor(ids).select("-content")
   ```
5. **Exact ODE Anchors**: `collabService.js:119-185,328-365`, `documentAccess.js:15-18`, `documentRoutes.js:39-45`.
6. **Active Mastery Exercise**:
   - Why does `documentAccess.js:16` run `getDocumentAccess(..., "owner collaborators")` *before* `collab.flush(id)`, and why does `documentRoutes.js` call `flushFor(ids)` instead of `flushAll()`?

---

## Mental Model 5: Collaboration Epochs (`restoreCount`) & Time-Travel Safety

1. **Simple Intuition**: Restoring an earlier version isn't like pressing Undo—you want a clean timeline break so a sleeping laptop from yesterday can never silently merge obsolete paragraphs back onto the restored document. `Document.restoreCount` acts as a timeline universe counter: old edits stay quarantined in their dead epoch (`epoch = 0`), while the restored copy begins a fresh universe (`epoch = 1`).
2. **Real-World Analogy**: Publishing `"2nd Edition"` of a manual. Draft notes scribbled in margins of the `"1st Edition"` (`epoch: 0`) cannot be pasted blindly into `"2nd Edition"` page numbers (`epoch: 1`); the editor shows a warning banner instead.
3. **Reference Diagram**:

   ![Version Restore Epoch Flow](docs/engineering-handbook/diagrams/rendered/10-version-restore-epoch-flow.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Restore v2 (in Epoch 0):
     withLock ─▶ flushLocked ─▶ autoSnapshot("pre-restore") ─▶ $inc restoreCount (0 ─▶ 1)
       └─▶ startEpochLocked(1): delete Epoch 0 CollabUpdate rows, seed fresh Y.Doc
       └─▶ broadcast "document-restored" ─▶ clients call session.reset(1) (generation++, new Y.Doc)
   Stale client (still at Epoch 0):
     yjs-update / yjs-sync ─▶ code:"stale" ─▶ blocked=true ─▶ stash localStorage draft (reason:"restored")
   ```
5. **Exact ODE Anchors**: `versionRoutes.js`, `collabService.js:363-383`, `collabSession.js:208,139,256-269`.
6. **Active Mastery Exercise**:
   - List in exact order what `startEpochLocked` and `CollabSession.reset(newEpoch)` do, and explain what happens to pre-restore content if the user regrets restoring v2 10 seconds later.

---

## Mental Model 6: Comment Anchoring Across Edits, Images & Epochs

1. **Simple Intuition**: Counting characters from the top of the document breaks as soon as a teammate types above you. Instead, `Y.RelativePosition` staples your comment directly onto the first and last letters of the word itself—so even if 5 pages are typed above it, the staple moves with the word. Images still occupy `1` slot in Quill, so backend `indexText()` represents every embed as `"\uFFFC"` (`rangeHighlight.js` `indexedText()` uses `"\u0000"`) to prevent off-by-N drift.
2. **Real-World Analogy**: Clipping sticky notes onto *physical letter tiles* on a Scrabble board (`Y.RelativePosition`) instead of writing `"row 4, column 12"`. Across a restore (`epoch` reset), the tiles are replaced, so the server searches for the copied sentence (`quote` via `findQuote`) near the old position and re-clips the note cleanly.
3. **Reference Diagram**:

   ![Comment Anchor Lifecycle](docs/engineering-handbook/diagrams/rendered/09-comment-anchor-lifecycle.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Author highlights range [index, length]:
     anchor = { start: RelPos(index, assoc=0), end: RelPos(index+length, assoc=-1), epoch }
     quote  = indexText(ytext).slice(index, index+length)   // backend server fallback (client sends q.getText() at TextEditor.js:825)
   Live edits (same epoch): withLivePositions() decodes RelPos ─▶ exact {index, length}
   Cross-epoch restore:     resolveComments() searches findQuote() ─▶ upgrades anchor (or marks orphaned)
   ```
5. **Exact ODE Anchors**: `commentAnchor.js:16-48`, `collabService.js:424-528` (`indexText`, `findQuote`, `resolveComments`), `rangeHighlight.js`.
6. **Active Mastery Exercise**:
   - Explain why `start` uses `assoc = 0` while `end` uses `assoc = -1`, and predict what breaks if `indexText()` skipped image objects instead of substituting `"\uFFFC"`.

---

## Mental Model 7: In-Memory JWTs, Rotating Refresh Cookies & Instant Revocation

1. **Simple Intuition**: ODE splits credentials by role: a short-lived (`15 min`) access JWT lives *only* in JS memory so XSS cannot steal a persistent key and closing tabs clears it, while long-lived continuity stays locked in an `HttpOnly` refresh cookie that rotates every single use so stolen cookie replays trigger instant session destruction.
2. **Real-World Analogy**: Visiting a high-security vault: your front-desk badge (`liveToken`) expires every 15 minutes and stays pinned inside your coat pocket (JS RAM). To get a new 15-minute badge, you present a single-use numbered voucher (`ode_rt`) inside a tamper-evident envelope (`HttpOnly`); if the guard sees an *already-used* voucher #41 come back 30 seconds later (theft!), they void voucher #42 too (`Session` deleted) and lock every door (`tokenVersion++` + `endUserSessions`).
3. **Reference Diagram**:

   ![Session Security Flow](docs/engineering-handbook/diagrams/rendered/12-session-security-flow.png)

4. **Simplified ASCII Mental Model**:
   ```text
   Login (GSI): POST /auth/nonce ─▶ Google ID token ─▶ POST /auth/google ─▶ Set-Cookie ode_rt + JSON {token}
   API Call:    Authorization: Bearer <liveToken in RAM>
                  └─ 401 ─▶ single-flight POST /auth/refresh (Cookie + X-ODE-CSRF:1)
                              ├─ matches refreshHash ─▶ rotate to prevHash, set new cookie + JWT
                              ├─ matches prevHash <= 10s ─▶ 409 "race" (multi-tab retry)
                              └─ matches prevHash > 10s  ─▶ delete Session! (theft detected)
   ```
5. **Exact ODE Anchors**: `AuthContext.js`, `lib/api.js`, `authRoutes.js`, `sessions.js:18-78`, `middleware/auth.js`.
6. **Active Mastery Exercise**:
   - Trace what happens across 2 open browser tabs if User A clicks `"Sign out"` in Tab 1 while Tab 2 holds a live WebSocket AND an un-expired `15 min` access JWT.

---

## Mental Model 8: Defense-in-Depth Isolated PDF Export (`ode-renderer`)

1. **Simple Intuition**: Converting rich HTML into PDF requires a real browser engine (Chromium)—one of the largest attack surfaces on earth. Rather than letting Chromium run inside the backend API process next to MongoDB secrets and internal DNS, ODE banishes Chromium into a stripped, read-only, internet-less bunker container (`ode-renderer`), feeds it pre-escaped HTML with external image URLs neutralized, shuts JavaScript off, and verifies `%PDF-` magic bytes on return.
2. **Real-World Analogy**: Passing untrusted mail through an armored glovebox in an airlocked room (`internal: true`, `cap_drop: ALL`, `setJavaScriptEnabled(false)`), instead of opening suspicious envelopes right next to your bank vault (`MONGO_URI`, `JWT_SECRET`).
3. **Reference Architecture Diagram**:

   ![Tech Stack and Container Boundaries](docs/engineering-handbook/diagrams/rendered/02-tech-stack-architecture.png)

4. **Simplified ASCII Mental Model**:
   ```text
   GET /export/:id/pdf ─▶ requireAuth + withDocumentAccess("read") [auto collab.flush!]
     └─▶ deltaConverters (escapeHtml + safeUrl) ─▶ pdfService.buildHtml (strip http(s) imgs)
           └─▶ render-proxy ─▶ ode-renderer (internal:true, isolated, read-only, cap_drop:ALL)
                                 └─ Chromium (JS OFF, data:-only requests, queue <= 2+6)
           ◀── validate HTTP 200 + application/pdf + <= 50MB + "%PDF-" magic bytes
   ```
5. **Exact ODE Anchors**: `exportRoutes.js:34-49`, `deltaConverters.js:8-67`, `pdfService.js:28-68`, `pdfRenderCore.js:11-50`, `renderer/server.js`, `docker-compose.yml`.
6. **Active Mastery Exercise**:
   - Name all 5 defense layers between an attacker injecting `<script>fetch("http://mongo1:27017")</script>` or `<img src="http://169.254.169.254/">` into a document and your MongoDB primary.

---

# PART 7 — PERSONAL KNOWLEDGE ASSESSMENT (120 QUESTIONS)

Take this closed-book mastery exam after finishing Parts 1–6. Attempt all 120 questions before checking the separate **Part 7 Answer Key & Scoring Rubric** below.

---

## Section A — Conceptual Questions (1–50)

1. What are the 4 valid document access roles in ODE, and where is each stored (`owner` vs `collaborators`)?
2. Why does ODE store live document edits inside `CollabUpdate` rows instead of rewriting `Document.content` on every keystroke?
3. What is the difference between a Yjs CRDT update and a Yjs State Vector?
4. Why does `yQuill.js` need only ~53 lines compared to integrating ProseMirror with Yjs?
5. Explain what a "Collaboration Epoch" (`Document.restoreCount`) represents.
6. What happens if an unauthorized authenticated user requests `GET /documents/:foreignDocId`—and why?
7. Why is the short-lived access JWT kept in JavaScript module memory (`liveToken`) instead of `localStorage`?
8. Why does the refresh token cookie use `Path=/auth` and `HttpOnly`?
9. What attack does the `X-ODE-CSRF: 1` custom header + `Origin` check defeat on `/auth/refresh` and `/auth/logout`?
10. Distinguish `REFRESH_GRACE_MS` (`10 s`) multi-tab race handling from expired-grace `prevHash` replay.
11. What happens to a user's active WebSockets across *both* `backend1` and `backend2` when they click Sign Out?
12. Explain the difference between advisory Redis leases (`ode:lock:<docId>`) and durable MongoDB fencing tokens (`collabFence`).
13. Why does `db.js` explicitly specify `w: "majority"`, `journal: true`, and `readConcernLevel: "majority"`?
14. What does ODE do if Redis becomes completely unreachable while `NODE_ENV=production` or coordination is enabled?
15. Why does `CollabSession` batch local updates for `30 ms` instead of sending every keystroke immediately?
16. Explain Invariant #2 (**Never Acknowledge Before Majority Persistence**).
17. Contrast live-tab offline editing (using `Y.Doc`) vs closed-tab offline recovery (using `localStorage` `ode_draft_v1:<docId>`).
18. Why does `drafts.js` apply 3-way Operational Transformation (`rebaseDraft`) instead of overwriting `server.content` blindly?
19. Under what two conditions does `classifyDraft()` return `{ kind: "stale" }`?
20. Explain why `RecoveryDialog` forces saving a safety checkpoint *before* merging or replacing a stale draft.
21. Why does `commentAnchor.js` use `Y.RelativePosition` instead of plain character `{ index, length }` offsets?
22. How do backend `indexText()` (`collabService.js`) and frontend `indexedText()` (`rangeHighlight.js`) prevent off-by-N drift across images?
23. Explain the difference in `assoc` (`0` vs `-1`) on comment anchor `start` vs `end`.
24. How are comments upgraded cleanly after a document restore changes epochs (`restoreCount`)?
25. What does `Comment.resolved` change functionally vs deleting a comment?
26. Why must `EditorToolbar.js` stay wrapped in `React.memo` with no reactive props?
27. Contrast `CSS.highlights` (`rangeHighlight.js`) with Quill's `formatText()` for highlighting Find & Replace matches.
28. Why does `TextEditor.js` run Quill inside `.ql-editor` completely outside React `useState`?
29. What do `/health` vs `/ready` test, and how does Nginx treat a `503` from `/ready`?
30. Why does Socket.IO in ODE configure `transports: ["websocket"]` without HTTP long-polling (`ADR-008`)?
31. Why is Chromium stripped out of the production `backend` Docker image in favor of `ode-renderer` behind `render-proxy`?
32. Name at least 4 container or Chromium security layers isolating `ode-renderer`.
33. Why do both `backend` and `renderer` enforce bounded concurrency (`PDF_CONCURRENCY=2`, `PDF_QUEUE=6`)?
34. Why does `exportRoutes.js` validate `req.doc` through `withDocumentAccess("read")` before generating PDF/DOCX/MD?
35. Contrast `Document` field `collabHeadSeq` vs `collabMaterializedSeq`.
36. Why must `DocumentSchema.collaborators[].userId` and `CommentSchema.replies[].userId` declare `ref: "User"` even though `fakeModels.js` works without it?
37. Why does `GET /documents` use `.select("-content")` and `collab.flushFor(ids)` instead of `collab.flushAll()`?
38. Explain keyset pagination (`?before=`) in `versionRoutes.js` vs `SKIP`/`OFFSET` pagination.
39. Why are `Version` schema fields marked `immutable: true`?
40. What happens if a database has duplicate `(documentId, versionNumber)` rows from legacy writes?
41. Why does `coordination.js` maintain a local `in-memory` lock Promise queue in front of Redis?
42. Explain why Redis data loss (restarting Redis on an empty data directory) causes zero permanent document loss in ODE.
43. What happens during Sentinel scenario 12 (`-failover-abort-no-good-slave`), and why does ODE refuse to pick a replica itself?
44. Explain `clientView()` in `documentRoutes.js` and why `starredBy` is never returned raw.
45. Why does `productionProblems()` fail closed at startup if `COOKIE_SAMESITE=none` is set without `TLS_TERMINATED=1`?
46. Why must custom Nginx `location` blocks repeat `include` of security headers?
47. Explain why static metric names are required in `utils/metrics.js` (never embedding `documentId`).
48. Why does `Avatar.js` set `referrerPolicy="no-referrer"`?
49. Why does `security-headers.inc` use `Cross-Origin-Opener-Policy: same-origin-allow-popups`?
50. What product area does `FINAL_PRODUCT_AUDIT.md` explicitly mark `MISSING`, and what infrastructure checks remain `UNTESTED` externally?

---

## Section B — Source-Code Navigation Questions (51–80)

51. Which exact file and exported function bridges Quill `text-change` events and `Y.Text` updates?
52. What is the exact string value of `BINDING` in `yQuill.js`?
53. In `frontend/src/lib/collabSession.js`, what are the exact values of `BATCH_MS`, `ACK_TIMEOUT_MS`, and `RETRY_MS`?
54. Where is `antiEntropyMs` (`30000`) initialized and executed inside `CollabSession`?
55. In `frontend/src/TextEditor.js`, what are `MAX_IMAGE_BYTES`, `DRAFT_THROTTLE_MS`, `MAX_HASH_LENGTH`, and `MAX_BASE_LENGTH`?
56. Where are `PAGES_MIN_WIDTH` (`880`), `PAGE_HEIGHT` (`1056`), and `GAP` (`32`) defined?
57. Which helper in `frontend/src/lib/drafts.js` computes the order-independent FNV-1a delta hash, and which prefix stores drafts in `localStorage`?
58. In `frontend/src/lib/api.js`, which exported functions hold and update `liveToken`?
59. Where is the HTTP header CSRF constant `"X-ODE-CSRF"` defined on frontend vs verified on backend (`csrfOk`)?
60. Which backend middleware file enforces `"owner collaborators"` auth check *prior* to calling `collab.flush(id)`?
61. In `backend/src/routes/shareRoutes.js`, what line implements the fail-closed role allowlist returning `400` on invalid roles?
62. Which backend service executes an atomic MongoDB aggregation pipeline to swap `owner` and `collaborators`?
63. What function in `backend/src/sockets/collaborationSocket.js` re-validates all connected sockets on a document across cluster instances?
64. Where do per-socket rate buckets live in `collaborationSocket.js`, and why are they NOT stored on `socket.data`?
65. Which function in `collaborationSocket.js` runs on a `SOCKET_REVALIDATE_MS` (`30000 ms`) timer?
66. In `backend/src/services/coordination.js`, what are the Redis lock key prefix and `LOCK_TTL_MS` / `LOCK_WAIT_MS` defaults (or lines)?
67. Which file wraps `AsyncLocalStorage` to carry active `docId -> fenceToken` locks across async calls?
68. What two methods on `fencing.js` enforce single-document conditional `collabFence` + `restoreCount` checks?
69. In `backend/src/models/CollabUpdate.js`, write the exact fields of both indexes declared on `CollabUpdateSchema`.
70. In `backend/src/services/collabService.js`, what are the defaults of `COLLAB_MATERIALIZE_MS` and `COLLAB_COMPACT_EVERY`?
71. Which function in `collabService.js` cleans up or keeps a written `CollabUpdate` row if a post-write failure happens?
72. Which function in `collabService.js` deletes pre-restore `CollabUpdate` rows and seeds the new epoch?
73. Which regex constant in `backend/src/utils/logger.js` causes sensitive keys to be stripped from structured logs?
74. Which file contains the constant-time comparison protecting `GET /metrics` when `METRICS_TOKEN` is set?
75. In `backend/src/services/pdfService.js`, what HTTP options and response checks live in `renderRemote()`?
76. In `backend/src/services/pdfRenderCore.js`, what environment variable controls kernel network namespaces (`unshare -n`), and what error code is returned when the queue overflows?
77. Which function in `backend/src/services/deltaConverters.js` renders plain text for a Delta, and where is `safeFilename()` defined?
78. Which test helper enables deterministic OS `SIGSTOP` pausing (`ODE_FREEZE=1`) during lock integration tests?
79. Where does `backend/scripts/migrate-version-index.js` record original numbers before renumbering?
80. What `2` ports are opened on `backend/test/e2e-server.js` alongside `:3000` (API) for test control and built SPA hosting?

---

## Section C — Practical Scenario Questions (81–100)

81. User A is typing offline on a broken Wi-Fi train ride with their tab still open (`CollabSession` disconnected). Ten minutes later Wi-Fi returns. Does `RecoveryDialog` pop up, or how do edits sync?
82. Now suppose User A closed the tab completely while offline on the train, peers edited paragraph 2 on the server, and User A opens the URL back at home. What dialog appears, what options exist, and what happens to the server before applying User A's edits?
83. A developer removes `if (transaction.origin === BINDING) return` in `yQuill.js`. What symptom immediately appears when User A types one character?
84. You run `npm test` in `backend/` and all 124 tests pass after adding `.populate("resolvedBy", "name")` to `commentRoutes.js`—but in Docker staging `resolvedBy` renders as a raw hex ID string. Why did tests miss it, and where do you fix it?
85. An admin starts two `backend` replicas behind `nginx-lb` but leaves `REDIS_URL` and `REDIS_SENTINELS` empty in `.env`. What warning is logged at startup, and what breaks during multi-user collaboration?
86. User B is downgraded from `"editor"` to `"commenter"` in `ShareModal`. Even if a Redis pub/sub blip drops the `"role-changed"` push, how does the backend prevent User B from sneaking through one `"yjs-update"`?
87. You notice a junior dev added `GET /documents/:id/summary` using `[requireAuth]`, and on line 1 called `await collab.flush(req.params.id)` before calling `getDocumentAccess`. What attack vector did they just introduce?
88. Twenty users simultaneously click `"Export PDF"` when `PDF_CONCURRENCY=2` and `PDF_QUEUE=6`. Describe the exact HTTP responses across all 20 requests.
89. User C copies a stale `ode_rt` cookie from DevTools at `T = 0`, the real browser refreshes normally at `T = 1s`, and User C replays the stolen `ode_rt` at `T = 25s`. What happens to both User C's real browser and attacker session?
90. Now repeat Scenario 89, except two real browser tabs on the *same* computer hit `/auth/refresh` at `T = 1.00s` and `T = 1.40s` (`REFRESH_GRACE_MS = 10000`). What happens to Tab 2, and why doesn't it nuke the session?
91. Someone pastes `15 MB` JSON into `Document.content` or pastes a `4 MB` PNG image into the editor. Which size limits block the PNG vs JSON HTTP body (`MAX_IMAGE_BYTES` vs `maxHttpBufferSize` vs Express body limit)?
92. A backend crashes with `SIGKILL` `300 ms` after ACK-ing User A's word `"hello"`—before the `1000 ms` `scheduleMaterialize()` timer ran. When User B opens `GET /documents/:id` 2 seconds later, why isn't `"hello"` missing?
93. An operator runs `node scripts/migrate-version-index.js` on a legacy DB and gets exit code `2`. What safe CLI flag sequence resolves the conflict cleanly while keeping `--rollback` capability?
94. Someone adds a custom Quill embed `{ divider: true }` in the editor without updating `indexText()` (`collabService.js`) and `indexedText()` (`rangeHighlight.js`). Describe the exact user-facing bug that appears later in the document.
95. A developer changes `EditorToolbar` in `TextEditor.js` to accept live prop `wordCount={counts.words}` directly inside `EditorToolbar` and removes `memo()`. What subtle UI bug appears while typing inside a numbered heading or changing text color?
96. In production `.env`, `COOKIE_SAMESITE=none` is set without `TLS_TERMINATED=1` (or `JWT_SECRET="dev"`). What happens when running `node src/server.js` with `NODE_ENV=production`?
97. A user reports that clicking `"Export PDF"` on a document containing `<img src="https://evil.example/track.png">` succeeds, and the downloaded PDF renders `[image: ...]` or strips the external fetch. Why wasn't any HTTP request sent from Chromium to `evil.example`?
98. On a **bare-metal `mongod --replSet rs0 --keyFile`** host (without `docker-compose.ha.yml`'s container entrypoint), you forget `chmod 400` on the keyfile. What happens to MongoDB startup, and how does `docker-compose.ha.yml` differ?
99. During a rolling upgrade of the 3-node Redis cluster, an operator restarts `redis2` and `redis3` simultaneously instead of one at a time. Which `RUNBOOKS.md` rule did they violate and what risk does it create?
100. A teammate accidentally adds `{ userId: socket.data.userId, bucket: new TokenBucket(...) }` directly onto `socket.data`. Which cluster-wide feature throws serialization or missing-state bugs across backend workers?

---

## Section D — Advanced Interview Questions (101–120)

101. Deliver a crisp 30-second pitch and a structured 2-minute architectural pitch of ODE hitting all core reliability and security mechanisms.
102. Walk through every invariant violated if `"yjs-update"` acknowledged `{ ok: true }` before MongoDB `w: "majority"` returned.
103. Design-audit ODE's 3-layer `coordination` + `fencing` system: trace how each layer catches failures the previous layer misses (local Map vs Redis `SET NX PX` vs MongoDB `collabFence` + unique `{ documentId, epoch, seq }`).
104. Why does `assertHolder` use `{ w: 1 }` before `CollabUpdate.create` and `{ w: "majority" }` after? What subtle failure mode would happen if *both* used `{ w: 1 }`?
105. Trace `discardDeadEpochRow` + `collaborationSocket.js:357` (`res.relay`): why can a write ever be relayed to peers even when the sender's ACK returned `{ ok: false }`?
106. Explain the complete failure model during a Redis primary + Sentinel simultaneous kill (`failures.js` Scenario 5 vs Scenario 12).
107. Compare ODE's choice of `Y.Text` + Quill Deltas (`ADR-001`) against ProseMirror + `y-prosemirror` and ShareDB OT across engineering velocity, rich structures, and tombstones.
108. How does ODE handle tombstones when documents are heavily edited and restored over months?
109. Walk through every defense preventing XSS, CSRF, SSRF, IDOR/existence leakage, and clickjacking across frontend Nginx, React, Express, and `ode-renderer`.
110. Explain how CSS Custom Highlight API (`CSS.highlights`) + React isolation let ODE achieve lag-free typing alongside live Find & Replace + remote `quill-cursors`.
111. Trace live comment anchoring (`Y.RelativePosition`) + embed alignment (`\uFFFC`) + cross-epoch quote re-anchoring (`findQuote`) as one unified algorithm.
112. Suppose you must implement S3/MinIO external image uploads in ODE v2. Design the architecture while keeping MongoDB `< 16 MB`, `Version` snapshots immutable, and `ode-renderer` completely offline (`internal: true`).
113. How would you scale a single viral document from `20` concurrent editors to `500` concurrent editors without hitting `coordination.withLock` serialization saturation?
114. Explain why `fakeModels.js` gives fast TDD feedback (`124` unit tests) yet failed to prevent two real-database production bugs (`FINAL_PRODUCT_AUDIT.md` §2 & `Version` index)—and how `.github/workflows/ci.yml` prevents regressions.
115. Trace ODE's graceful shutdown sequence (`backend/src/server.js:215-240`) and explain *why* disconnecting sockets happens *before* `collab.flushAll()`, which happens *before* `coordination.drain()` and `coordination.shutdown()`.
116. Explain how `AuthContext.js` + `api.js` prevents `401` refresh storms when 8 dashboard/editor requests fire simultaneously on an expired access token.
117. Why does `TextEditor.js` pass `auth: (cb) => cb({ token: getLiveToken() || token })` instead of `{ token }`, and how does Socket.IO reconnect interact with `15-minute` token expiry?
118. Explain `migration` handling for legacy `localStorage` tokens (`ode_auth`) seen in `auth.test.js:24-31` and `RUNBOOKS.md` `LEGACY_TOKENS=off`.
119. How does `ownership.js`'s single-document aggregation pipeline prevent race conditions between ownership transfer and concurrent `share`/`unshare` operations?
120. After completing Phase 6 external verification gaps (`FINAL_PRODUCT_AUDIT.md` §6), list the exact 5 external checks required before declaring ODE production-ready for real customers.

---

# PART 7 ANSWER KEY & SCORING RUBRIC (ATTEMPT EXAM FIRST!)

## Section A Answer Key — Conceptual Questions (1–50)

1. `"owner"`, `"editor"`, `"commenter"`, `"viewer"`. `"owner"` is a top-level `Document.owner` ObjectId; the other three sit in `Document.collaborators[{ userId, role }]`.
2. Rewriting large JSON `Document.content` blobs on every keystroke causes write amplification and last-write-wins data loss; small append-only `CollabUpdate` binary rows persist concurrently at `w: "majority"`, while `Document.content` materializes every `1000 ms` or on `flush()`.
3. A **Yjs Update** carries encoded CRDT item additions/deletions to mutate state; a **Yjs State Vector** is a compact clock summary (`{ clientId -> clock }`) sent so a peer computes and replies only with missing updates (`Y.encodeStateAsUpdate(doc, sv)`).
4. `Y.Text` uses Quill's native Delta `{ ops: [...] }` format directly, avoiding any intermediate tree AST mapper (`yQuill.js` is only `53` lines).
5. `Document.restoreCount` is a monotonic timeline counter incremented on every version restore so old-epoch updates and `Y.Doc`s are strictly isolated from the restored document timeline.
6. HTTP `404` (`"Document not found"`), never `403`, preventing unauthorized callers from enumerating whether foreign document IDs exist (`documentAccess.js:20-22`, ADR-010).
7. JS memory (`liveToken`) prevents XSS payloads from stealing long-lived tokens out of `localStorage` and automatically vanishes on tab close (`AuthContext.js:14-17`).
8. `Path=/auth` ensures browsers only send the refresh cookie to authentication endpoints (`/auth/refresh`, `/auth/logout`), and `HttpOnly` prevents any JavaScript/XSS access (`sessions.js:23`).
9. Cross-Site Request Forgery (CSRF): browsers cannot set custom `X-ODE-CSRF` headers in simple cross-site requests without triggering a strict CORS preflight allowlisted by `allowedOrigins()`, plus backend checks `Origin` (`csrfOk()`).
10. Within `REFRESH_GRACE_MS` (`10 s`), replaying `prevHash` returns `409` `{ error: "race" }` so racing tabs retry with the newly rotated cookie; after `10 s`, replaying `prevHash` triggers theft detection (`Session.findOneAndDelete`) and terminates the session.
11. `POST /auth/logout` deletes MongoDB `Session` rows (`endAll`), increments `User.tokenVersion` (immediately failing `middleware/auth.js`), clears cookies, and broadcasts `io.endUserSessions(userId)` across instances via Redis pub/sub (`collaborationSocket.js:227`).
12. Redis `SET NX PX` is a fast, advisory mutual-exclusion lease that can lapse during worker freezes or Redis failovers; MongoDB `collabFence` (`$inc` at `w: "majority"`) + conditional updates make stalled/deposed holders fail deterministically at the durable database.
13. Without explicit `w: "majority", journal: true, readConcernLevel: "majority"` (`db.js:16`), cluster defaults (`w: 1`, `local`) can acknowledge writes on a single primary that later rolls back on election, or read un-committed primary rows (`db.js:4-12`).
14. Coordination **fails closed**: locked mutations throw/fail, `yjs-update` returns explicit errors, and `/ready` returns HTTP `503` until Redis returns (`coordination.js:23`).
15. Reduces WebSocket frame frequency, MongoDB `CollabUpdate` row count, and Redis lock contention by bundling rapid typing bursts into single `Y.mergeUpdates` payloads (`BATCH_MS = 30`).
16. The server must never return `{ ok: true }` on a socket ACK or `2xx` on a REST write—and never relay edits to peers—until MongoDB `w: "majority"` durability is confirmed (`collabService.js`, `db.js`).
17. Live-tab offline edits live inside `CollabSession`'s `Y.Doc` (`needsPush = true`) and auto-merge via `yjs-sync` state vectors upon reconnect; closed-tab offline edits persist in `localStorage` (`ode_draft_v1:<docId>`) as JSON Deltas recovered via `RecoveryDialog` + `rebaseDraft` OT.
18. When peers modified the server while a closed browser held an older draft base (`baseContent`), `rebaseDraft()` diffs both timelines from the common base (`base.diff(draft)` and `base.diff(current)`) and runs `theirs.transform(mine, true)` so collaborators' work isn't wiped out.
19. `classifyDraft()` returns `stale` with: (a) `reason: "restored"` if `draft.epoch !== server.restoreCount`, or (b) `reason: "newer-server"` if `draft.baseHash` (or `baseUpdatedAt`) differs from current server state.
20. Saving a server safety checkpoint right before overwriting or merging ensures the user can always recover pre-recovery server state cleanly from Version History (`RecoveryDialog.js:54`).
21. Plain integer indices break instantaneously when another user inserts/deletes earlier text; `Y.RelativePosition` binds to immutable CRDT character IDs that float automatically with text edits (`commentAnchor.js:4-7`).
22. Every embed object (e.g., an image) counts as length `1` inside Quill and `Y.Text`, whereas plain `.toString()` drops embeds and causes off-by-N drift; backend `indexText()`/`textStats.js` map embeds to `"\uFFFC"` while frontend `indexedText()` (`rangeHighlight.js:13`) maps them to `"\u0000"`—both preserving `1:1` index length.
23. `start` uses `assoc = 0` (sticks right/to first selected char so typing before selection stays outside); `end` uses `assoc = -1` (sticks left/to last char so typing inside extends selection while typing right stays outside) (`commentAnchor.js:6-7,18-19`).
24. `resolveComments()` searches `indexText` for stored `c.quote` near `c.position.index` (`findQuote()`), creates a new-epoch `Y.RelativePosition` silently when matched, or sets `orphaned` if missing (`collabService.js:492`).
25. `Comment.resolved = true` preserves the thread cleanly behind `"Show resolved (n)"` and allows re-opening, whereas deletion permanently removes the thread (`Comment.js:33-36`).
26. Quill mutates `.ql-toolbar` DOM elements when building dropdown pickers (`ql-header`, `ql-color`, `ql-font`); React re-rendering `EditorToolbar` fights Quill's DOM mutations (`EditorToolbar.js:4-6`).
27. `CSS.highlights` paints search highlights via Chromium/Web Highlight Registry in CSS layout only; `quill.formatText()` mutates document formatting, pollutes undo stacks, and syncs yellow spans to collaborators.
28. Storing every keystroke in React `useState` would force full component/DOM reconciliation delays and fight Quill's native selection/caret handling; React owns only outer chrome (`EditorStatus`, dialogs, counts, side panels).
29. `/health` tests only process liveness (`backend/src/server.js:98`); `/ready` tests MongoDB, Redis coordination/subscriber state, and non-shutdown status (`backend/src/server.js:101-112`)—a `503` signals Nginx to drain traffic without killing the container.
30. WebSocket-only skips HTTP long-polling completely, removing any need for Nginx sticky sessions (`ip_hash`) and allowing clean round-robin balancing across `backend1`/`backend2` (`ADR-008`).
31. Running Chromium inside the backend container exposes `MONGO_URI`, `JWT_SECRET`, and internal Redis/Mongo networks to any HTML/Chromium RCE/SSRF exploit (`ADR-007`).
32. Docker `internal: true` + `gateway_mode_ipv4: isolated`, `read_only: true` rootfs, `cap_drop: [ALL]`, `setJavaScriptEnabled(false)`, `data:`-only request interception, `unshare -n` (`PDF_NETNS`), and `buildHtml` stripping `http(s)` image URLs (any 4 valid).
33. Chromium processes are heavy (`RAM`/`CPU`); bounding concurrency prevents memory-exhaustion DoS on export bursts, failing excess calls quickly with `503` `Retry-After: 5`.
34. Enforces **Invariant #1**: denies unauthorized users with `404` before exporting *and* triggers `collab.flush(id)` so exported files include recent un-materialized edits.
35. `collabHeadSeq` is the highest `CollabUpdate.seq` claimed in the current epoch (`Document.js:51`); `collabMaterializedSeq` is the highest `seq` already materialized into `Document.content` (`Document.js:45`).
36. Real MongoDB/Mongoose `populate()` relies on schema `ref: "User"` to fetch referenced user profiles, whereas `fakeModels.js` manually joins arrays in memory without checking `ref` (`Document.js:20-22`, `Comment.js:40-42`).
37. Dashboard cards only need metadata/snippets (`-content` skips large Delta/image BSON blobs), and `collab.flushFor(ids)` avoids B3's `O(all active rooms)` lock amplification across inaccessible docs (`documentRoutes.js:39-45`).
38. Keyset (`versionNumber < before`) seeks cleanly via the `{ documentId: 1, versionNumber: 1 }` B-tree index in `O(log N)` without missing/duplicating rows when new versions arrive mid-scroll.
39. Revision history must act as an immutable audit/recovery log (`VersionSchema` sets `immutable: true` across fields, and restoring appends a *new* `kind: "restore"` revision rather than rewriting old ones).
40. MongoDB refuses to create the unique `{ documentId: 1, versionNumber: 1 }` index (`backend/src/server.js:194` logs `version.unique_index_missing`, `/metrics` sets `version_unique_index = 0`) until `migrate-version-index.js --apply --renumber` fixes collisions.
41. Same-process coroutines queue cleanly in Node JS Promises (`local` Map) without hammering Redis with doomed `SET NX PX` spin retries (`coordination.js:13`).
42. Redis holds only ephemeral pub/sub relays and advisory `15 s` leases; all committed document edits live in MongoDB (`CollabUpdate`, `Document`, `Version`) (`RUNBOOKS.md` §7–8).
43. Sentinels refuse failover because replica link downtime exceeds `(time since master down) + 10 × down-after-milliseconds`; promoting blindly would risk lost locks, so ODE fails closed until the old Redis master is restarted (`RUNBOOKS.md` §4).
44. Destructuring out `starredBy` into per-user boolean `starred` hides which collaborators starred a document (`documentRoutes.js:24-28`).
45. `productionProblems()` (`backend/src/config/production.js:14`) checks `env.TLS_TERMINATED !== "1"` when `COOKIE_SAMESITE=none` so cross-site `None` cookies are never paired with plain HTTP (meanwhile `sessions.js:16` automatically sets the `Secure` attribute whenever `SameSite=none` or `NODE_ENV=production`).
46. Nginx drops parent-block `add_header` directives inside any `location` block defining its own `add_header` (e.g., `Cache-Control` on `/static/`), so security headers must be re-included per block (`frontend/nginx.conf`).
47. Dynamic IDs in metric keys grow memory linearly forever and overload time-series cardinality (`metrics.js:3-5`).
48. Prevents leaking the current editor document URL in the `Referer` header when fetching user profile photos from Google (`Avatar.js`).
49. `same-origin` breaks `window.postMessage` between the Google OAuth sign-in popup and the app opener; `same-origin-allow-popups` retains protection while allowing GSI login popups.
50. **MISSING**: Team/Workspace workflows (`FINAL_PRODUCT_AUDIT.md` §1.8). **UNTESTED externally**: real Google OAuth consent screen, Dockerfiles/official Docker images, full containerized HA topology, `iptables` partitions, TLS, Trivy scan, containerized `ode-renderer`, and ARM64 vs x86_64 builds (`§6`).

---

## Section B Answer Key — Source-Code Navigation Questions (51–80)

51. `frontend/src/lib/yQuill.js` — exported function `bindQuill(quill, ytext)` (`line 14`).
52. `{ name: "quill-binding" }` (`yQuill.js:12`).
53. `BATCH_MS = 30`, `ACK_TIMEOUT_MS = 10000`, `RETRY_MS = [2000, 5000, 10000, 30000]` (`collabSession.js:4-6`).
54. `collabSession.js:49` (`handlers.antiEntropyMs === undefined ? 30000 : handlers.antiEntropyMs`) and interval at `lines 67-72` (calling `this.sync()` when visible, unblocked, synced, idle, and connected).
55. `MAX_IMAGE_BYTES = 2.5 * 1024 * 1024`, `DRAFT_THROTTLE_MS = 400`, `MAX_HASH_LENGTH = 500000`, `MAX_BASE_LENGTH = 200000` (`TextEditor.js:57-60`).
56. `PAGES_MIN_WIDTH = 880` (`TextEditor.js:61`); `PAGE_HEIGHT = 1056` and `GAP = 32` (`TextEditor.js:677-678`, under comment `"A4-style page rhythm"` at `line 668`).
57. `hashContent()` (`drafts.js:85-93`); key prefix `PREFIX = "ode_draft_v1:"` (`line 8`).
58. `getLiveToken` and `setLiveToken` (`frontend/src/lib/api.js:15-16`).
59. Frontend: `AuthContext.js` (`"X-ODE-CSRF": "1"`); Backend: `csrfOk(req)` in `backend/src/services/sessions.js:72-77`.
60. `backend/src/middleware/documentAccess.js` (`lines 15-18`: `withDocumentAccess`).
61. `backend/src/routes/shareRoutes.js:65-67` (`if (role !== undefined && !["viewer", "commenter", "editor"].includes(role)) return res.status(400)...`).
62. `backend/src/services/ownership.js` (`transferOwnership`).
63. `io.revalidateDocument` in `backend/src/sockets/collaborationSocket.js:233-237`.
64. Inside local `const buckets = new Map()` (`collaborationSocket.js:50`), kept out of `socket.data` so `socket.data` stays plain JSON-serializable for cluster `fetchSockets()`.
65. `sweep` interval (`SOCKET_REVALIDATE_MS = 30000`) calling `revalidateLocal(d)` (`collaborationSocket.js:249-256`).
66. Prefix `"ode:lock:"` (`coordination.js:61`), `LOCK_TTL_MS = 15000` (`line 26`), `LOCK_WAIT_MS = 10000` (`line 27`).
67. `backend/src/services/lockContext.js` (`AsyncLocalStorage` exporting `run`, `current`, `setEnforcing`, `isEnforcing`).
68. `assertHolder` (`fencing.js:72-84`) and `guardedUpdate` (`fencing.js:91-103`).
69. `{ documentId: 1, epoch: 1, _id: 1 }` and `{ documentId: 1, epoch: 1, seq: 1 }` (`{ unique: true, partialFilterExpression: { seq: { $type: "number" } } }`) (`CollabUpdate.js:26-27`).
70. Defaults in `collabService.js`: `COLLAB_MATERIALIZE_MS = 1000` and `COLLAB_COMPACT_EVERY = 100`.
71. `discardDeadEpochRow()` (`collabService.js:217`).
72. `startEpochLocked()` (`collabService.js:373`).
73. `SENSITIVE = /token|password|secret|authorization|cookie|content|data|update|delta|ops|text|credential|email/i` (`logger.js:9`, dropped by `clean()` on `line 18`).
74. `backend/src/server.js:116-124` (`safeEqual(req.get("authorization") || "", ...)`).
75. `renderRemote()` (`pdfService.js:41`): sets `redirect: "error"`, `AbortController` timeout, checks HTTP `200`, `application/pdf` content-type, size `<= 50 MB`, and `%PDF-` magic header.
76. `PDF_NETNS` (`auto` | `off` | `require` in `pdfRenderCore.js:13`), queue overflow rejects with `{ code: "BUSY" }` (`line 37`).
77. `deltaToPlainText()` (`deltaConverters.js:178-182`); `safeFilename()` (`line 185`).
78. `backend/test/helpers/freeze-hook.js` (`ODE_FREEZE=1`).
79. In `Version.originalVersionNumber` (`Version.js:31`) and the audit collection `versionmigrationlog` (`migrate-version-index.js`).
80. `:3001` (built frontend SPA server) and `:3002` (test control HTTP server exposing `/block`, `/unblock`, `/restart`) (`e2e-server.js:46-68`).

---

## Section C Answer Key — Practical Scenario Questions (81–100)

81. `RecoveryDialog` does **not** pop up—User A's open `CollabSession` buffered edits inside its in-memory `Y.Doc` (`needsPush = true`), reconnects, and calls `sync()` (`yjs-sync` state vector diff), merging automatically with zero user prompt (`collabSession.js:189-229`).
82. On reopen, `classifyDraft()` finds `{ kind: "stale", reason: "newer-server" }`. `RecoveryDialog` pops up showing Word previews and a `"Merge my changes"` button (if `baseContent` exists). Clicking it saves a pre-recovery server safety checkpoint first, then runs `rebaseDraft()` 3-way OT to apply User A's edits atop peers' edits (`RecoveryDialog.js:19,51-54`, `drafts.js:128-133`).
83. Infinite feedback echo / stack overflow / duplicated edits: Quill fires `text-change` → `onQuill` mutates `ytext` → `ytext` fires `onY` → `onY` calls `quill.updateContents(..., "api")` (`source !== "silent"`) → fires `text-change` again (`yQuill.js:22-34`).
84. `fakeModels.js` joins IDs blindly without validating Mongoose `ref: "User"`, hiding omitted `ref` bugs in unit tests (`FINAL_PRODUCT_AUDIT.md` §2 Bug #2). Add `ref: "User"` on `resolvedBy` in `Comment.js` AND verify with a real-DB test in `backend/test/integration/`.
85. Startup logs `redis.not_configured` (`backend/src/server.js:184`). Because `@socket.io/redis-adapter` and remote locks are off, clients on `backend1` never receive `yjs-update` relays from `backend2`, and both instances race independently on MongoDB writes without cross-instance `withLock` coordination.
86. Every incoming `"yjs-update"` runs `await getDocumentAccess(documentId, socket.data.userId)` (`collaborationSocket.js:337`), pushes `"role-changed"`, updates `socket.data.role`, checks `!canEdit("commenter")`, logs `collab.update_denied`, and returns `{ ok: false, code: "forbidden" }` without writing a byte.
87. Violates **Invariant #1 (Authorize Before Flush)**: any authenticated stranger knowing/guessing a Mongo ObjectId can force `backend` to acquire Redis locks and run MongoDB materialization writes against foreign documents (DoS + side-channel).
88. `2` begin rendering inside `ode-renderer` (`running < 2`), `6` block cleanly in `waiting` (`waiting.length < 6`), and the remaining `12` immediately fail inside `acquire()` (`code: "BUSY"`), returning HTTP `503` with header `Retry-After: 5` (`pdfRenderCore.js:35-38`, `exportRoutes.js:42-44`).
89. Because `T = 25s > REFRESH_GRACE_MS (10s)`, `sessions.js:59` detects `prevHash` replay as cookie theft, deletes the entire `Session` document via `findOneAndDelete`, clears the cookie, and `authRoutes` + `endUserSessions` sign User C out completely across all tabs.
90. `1.40s - 1.00s = 0.40s <= REFRESH_GRACE_MS (10s)`, so `sessions.js:57-58` returns `{ error: "race" }` → HTTP `409`; Tab 2 sees `409` and retries `/auth/refresh` using the updated cookie jar cleanly (`auth.test.js:40-45`).
91. Client-side image insertion checks `MAX_IMAGE_BYTES` (`2.5 MB`, `TextEditor.js:57`) first; Socket.IO frame limit is `maxHttpBufferSize = 10 MB` (`collaborationSocket.js:43`) + `collabService` `MAX_UPDATE_BYTES = 8 MB`; Express HTTP JSON middleware sets `limit: "1mb"` (`backend/src/server.js:83`), returning HTTP `413` on `15 MB` JSON.
92. `"hello"` was persisted as a binary `CollabUpdate` row with `{ w: "majority" }` *before* the server returned `{ ok: true }` (`Invariant #2`). When `GET /documents/:id` hits `withDocumentAccess("read")`, `collab.flush(id)` folds all uncommitted `CollabUpdate` rows into `Document.content` immediately.
93. Run `cd backend && node scripts/migrate-version-index.js --apply --renumber`. It resolves collisions, preserves `originalVersionNumber`, writes reversible metadata into `versionmigrationlog`, and builds the unique index cleanly.
94. Every comment highlight, quote search, and cursor highlight positioned *after* the divider shifts `1` character too early for every preceding divider, misaligning yellow highlights and re-anchored quotes across edits (`Invariant #5`).
95. Removing `memo()` / passing dynamic `wordCount` forces React to re-render `EditorToolbar` on keystrokes, colliding with Quill's native `.ql-toolbar` DOM pickers (breaking dropdown menus and resetting Quill toolbar UI state, **Invariant #7**).
96. `productionProblems()` (`backend/src/config/production.js:14`) detects weak `JWT_SECRET` or `COOKIE_SAMESITE=none` without `TLS_TERMINATED=1`, fails closed (`process.exit(1)`), and prints diagnostic errors to stderr (`RUNBOOKS.md` §10, ADR-010).
97. `buildHtml(doc)` in `pdfService.js` strips external `http(s)` image URLs; additionally inside Chromium, `setRequestInterception(true)` blocks everything except `data:`, `chrome-extension`/flags prevent external resolution, and `ode-renderer` sits on `internal: true` + `gateway_mode_ipv4: isolated`.
98. Bare-metal `mongod` aborts startup when the keyfile permissions are group/world-readable (`chmod 400` required). By contrast, `docker-compose.ha.yml:20` copies `/ha/mongo-keyfile` to `/data/keyfile` and runs `chmod 400 /data/keyfile && chown mongodb:mongodb /data/keyfile` automatically before starting `mongod` (operators still `chmod 400` host files per `RUNBOOKS.md` for host secrecy).
99. Violates `RUNBOOKS.md` §2 rule `"Never restart two Redis nodes at once"`. Restarting 2 nodes together leaves fewer than 2 voting/synced nodes and breaks replication redundancy / quorum safety until one recovers.
100. `io.in(docId).fetchSockets()` (cross-instance presence, `collaborationSocket.js:48-50`) serializes `socket.data` over Redis pub/sub—non-JSON class methods or circular properties break/drop serialized socket state cleanly warned against at `collaborationSocket.js:48`.

---

## Section D Answer Key — Advanced Interview Questions (101–120)

101. **30s**: Docs (ODE) is a Google Docs-style collaborative rich-text platform combining React 18 + Quill 2 + Yjs CRDT (`Y.Text`) over WebSockets, backed by MongoDB majority durability and Redis/Sentinel coordination, featuring version epochs, anchored comments, offline 3-way OT recovery, rotating cookie auth, and network-isolated Chromium PDF rendering. **2m**: expands into the 5 pillars (`CollabUpdate` WAL + `1000 ms` materialization + `flush()`, `coordination` + `collabFence` + unique `{docId, epoch, seq}`, `restoreCount` epochs + `findQuote` + OT recovery, `liveToken` + `HttpOnly` refresh rotation w/ `10 s` race grace & `tokenVersion` revocation, and `ode-renderer` bunker container).
102. Breaks **Invariant #2**: UI falsely tells the author `"Saved"` while edits sit only in volatile RAM or un-replicated primary storage; crash/election silently loses acknowledged user data and violates offline draft deletion timing (`onBase` / `clearDraft`).
103. Layer 1 (`local` Map) serializes in-process tasks cheaply; Layer 2 (`Redis SET NX PX 15000` + Lua release, fail-closed on outage) provides common-case mutual exclusion across workers; Layer 3a (`Document.collabFence` `$inc w: "majority"` + `AsyncLocalStorage` + `assertHolder` claim/commit) catches paused/frozen lock holders; Layer 3b (`CollabUpdate` unique partial `{documentId, epoch, seq}`) prevents log fork corruption even across arbitrary stalls.
104. `claim` (`w: 1`) confirms fence validity quickly on primary before row insert without blocking every batch behind extra majority consensus; `commit` (`w: "majority"`) proves the caller STILL owns the fence across a quorum *after* writing before acknowledging `{ ok: true }`. If `commit` used `w: 1`, a deposed stale primary could falsely verify its own stale `collabFence` and send a lying `{ ok: true }` ACK right before rolling back.
105. If `CollabUpdate.create` succeeded (persisting `seq N` in current epoch) and a subsequent step failed (so sender receives `{ ok: false }` ACK and stays `"dirty"` to retry), `discardDeadEpochRow` checks if epoch changed: when `epoch` didn't change, it keeps the durable row (`keptRow = true`) and sets `relay = true` so peers receive committed log entry `seq N` without permanently stalling until sender retries (`collaborationSocket.js:357`, `collabService.js:217`).
106. In Scenario 5 (`5 s` Sentinel outage), Sentinels see replica link downtime cleanly below `10 × down-after` and promote a replica automatically (`~1–4 s`). In Scenario 12 (`14 s` outage `> 10 × down-after`), Sentinel refuses promotion (`-failover-abort-no-good-slave`) to avoid promoting stale locks; ODE stays fail-closed (`/ready` `503`, zero writes acked) until an operator restarts the old primary.
107. ShareDB OT struggles offline without central sequence coordination; ProseMirror + `y-prosemirror` needs schema-heavy XML node mapping; `Y.Text` + Quill 2 speaks Quill Delta directly (`53`-line `yQuill.js`) and converges offline deterministically, trading off block-tree schemas (e.g. tables) and requiring periodic compaction (`compactLocked`) + epoch boundaries (`restoreCount`) for tombstones.
108. Every `COLLAB_COMPACT_EVERY` (`100`) updates triggers `compactLocked()` merging rows with `Y.mergeUpdates`, bounding log length; more importantly, every version restore bumps `restoreCount`, destroys client `Y.Doc`s, drops old-epoch `CollabUpdate`s, and starts a tombstone-free `Y.Doc` from materialized `Version.content`.
109. XSS: `liveToken` in RAM + strict `gen-csp.js` + `escapeHtml`; CSRF: `X-ODE-CSRF: 1` + `Origin` + `SameSite`; SSRF: `safeUrl` + strip `http(s)` imgs + `setJavaScriptEnabled(false)` + `data:`-only interception + `internal: true` isolated `ode-renderer`; IDOR/probing: `withDocumentAccess` authz *before* flush returning `404` for strangers; Clickjacking: `X-Frame-Options` / `frame-ancestors` in `security-headers.inc` + Helmet.
110. Quill owns `.ql-editor`; `EditorToolbar` (`React.memo`) stays static; Find & Replace highlights paint via virtual `Range`s inside `CSS.highlights` (`rangeHighlight.js`); remote cursors paint via `quill-cursors` module overlay—zero React reconciliation or Delta emission hits typing critical path.
111. Live edits anchor via `Y.RelativePosition` (`start=0`, `end=-1`) translated dynamically by `withLivePositions()`; 1-char embed slots (`"\uFFFC"` in backend `indexText()`/`textStats.js` vs `"\u0000"` in frontend `indexedText()`) preserve `1:1` index alignment across images; across epoch resets, `resolveComments()` searches `indexText` near prior index via `findQuote()` and upgrades anchors cleanly (or flags `orphaned: true`).
112. Upload images via presigned/authenticated endpoint to S3/MinIO returning `asset://<sha256>`, add strict validator in `Document`/`deltaConverters`, store `asset://` inside `Version.content` immutably (keep data-URI fallback for historical docs), and let `backend` (`pdfService.buildHtml`) fetch authorized `asset://` bytes server-side and inline as `data:` (or localhost mount) *before* sending HTML to network-isolated `ode-renderer`.
113. Replace per-batch distributed `withLock` round-trips with sticky room routing (Nginx hash or Redis directory) to a single designated room writer holding an in-memory `Y.Doc` + renewable lease + cached `collabFence`, executing group commits (`Y.mergeUpdates` across N peers every `30–50 ms`) with one `CollabUpdate` `w: "majority"` write + one `commit` fence check before fanning out bulk ACKs.
114. `fakeModels.js` mocked schemas in JS objects without validating Mongoose `ref` population (`Comment` replies `"Unknown user"`) or MongoDB unique index failures (`Version` duplicate `versionNumber`). `.github/workflows/ci.yml` gates merges with a mandatory `integration` job running all `18` real `mongod` + `redis-server` tests and forbidding any skipped tests (`skipped > 0` fails CI).
115. Set `shuttingDown = true` (`/ready` → `503` so LB stops routing new work); close HTTP server listening; `io.disconnectSockets(true)` first (forces active clients to reconnect/failover immediately rather than holding sockets open); `collab.flushAll()` (materializes pending updates); `coordination.drain(5000)` (completes in-flight locked tasks cleanly while Redis still stays open); `coordination.shutdown()` + `mongoose.disconnect()` last (`backend/src/server.js:215-240`).
116. Single-flight `refresh()` promise memoization inside `AuthContext.js` + `api.js` `setRefresher` shares one `/auth/refresh` POST across concurrent `401` responses on page/dashboard load, retrying failed calls once (`retried = true`) with the new `liveToken` without triggering multi-refresh cookie rotation storms.
117. Passing a function `auth: (cb) => cb({ token: getLiveToken() || token })` runs dynamically on every Socket.IO reconnect attempt; if a network blip happens 25 minutes after mount (after the initial `15-minute` JWT expired and HTTP calls rotated `liveToken`), Socket.IO reconnect sends the fresh `liveToken` instead of failing auth forever.
118. `AuthContext` checks `localStorage.getItem("ode_auth")` on startup, calls `/auth/refresh` / `/auth/google` exchange once with `Authorization: Bearer <legacy>`, transitions into memory-only + `HttpOnly` cookie session, deletes `ode_auth` from `localStorage`, and `LEGACY_TOKENS=off` allows disabling legacy token migration cleanly in production once clients have rolled (`auth.test.js:24-31`, `RUNBOOKS.md`).
119. `ownership.js` issues a single `Document.findOneAndUpdate` matching `{ _id: documentId, owner: from }` with an atomic aggregation update pipeline computed server-side from live `$collaborators`—so racing ownership transfers match `0` docs cleanly on the second call, and concurrent `share`/`unshare` additions aren't overwritten by stale read-modify-write JS arrays.
120. From `FINAL_PRODUCT_AUDIT.md` §6: (1) Real Google OAuth consent-screen sign-in (`qa/google-real-verify.js`); (2) Production Docker image builds from all Dockerfiles (`backend`, `renderer`, `frontend`); (3) Containerized HA topology execution (3 mongo, 3 redis, 3 sentinel, 2 backend, nginx, renderer) including real `iptables` partitions & containerized PDF export; (4) TLS termination verification (`TLS_TERMINATED=1`); (5) Container security/image scan (Trivy) + architecture parity (`x86_64` vs `ARM64`).

---

## Self-Assessment Scoring Rubric (120 Points Total)

Score **1 point** per complete, accurate answer grounded in ODE's actual mechanisms (0.5 points if right idea without exact ODE file/mechanism nuance; 0 points if inaccurate).

| Score Range | Mastery Band | Readiness Assessment | Recommended Action |
|---|---|---|---|
| **105 – 120** | **Principal / Staff Mastery** | Ready to lead architecture reviews, incident response, and senior/staff interviews on ODE. | Keep handbook as reference; build a capstone v2 extension (Challenge 15 or S3 asset design). |
| **85 – 104** | **Senior Full-Stack Readiness** | Solid command of ODE internals; minor gaps in subtle concurrency, Sentinel, or fail-closed edge cases. | Re-drill missed questions in Part 4 Debugging Simulations & Part 6 Mental Models. |
| **60 – 84** | **Intermediate Contributor** | Understands product flows and core stack, but still relies on handbook lookup for fencing/epoch/OT details. | Walk through Part 2 Navigation Challenges 2, 4, 6, 7 live in the codebase. |
| **< 60** | **Onboarding / Foundation** | Still building foundational familiarity with ODE's distributed architecture. | Follow Chapter 17 Roadmap Levels 1–4 alongside `e2e-server.js` before retaking. |
