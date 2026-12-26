# ODE — Phase 20 Technical Correction Register

**Audited Artifacts:** [ODE_PROJECT_MASTERY_WORKBOOK.md](file:///Users/siddhantjanbandhu/Downloads/p6/ODE_PROJECT_MASTERY_WORKBOOK.md) & [ODE_PROJECT_MASTERY_WORKBOOK.docx](file:///Users/siddhantjanbandhu/Downloads/p6/ODE_PROJECT_MASTERY_WORKBOOK.docx)  
**Total Issues Logged:** `27` (`2` Critical, `5` High, `14` Medium, `6` Low)  
**Policy:** No automated edits applied to workbook or source files during Phase 20.

---

## Summary by Severity

| Severity | Count | Scope |
|---|---|---|
| **Critical** | `2` | Directly contradicts access-control/ownership rules or directs developers to dead code + redundant metrics |
| **High** | `5` | Wrong security env var (`TLS_TERMINATED` vs `COOKIE_SECURE`), nonexistent class properties, false DB epoch state reset claim, pre-existing feature presented as missing |
| **Medium** | `14` | Nonexistent `/api/` route prefixes, `\u0000` vs `\uFFFC` literal mismatch, wrong HTTP codes (`500` vs `503`), wrong UI strings/events, nonexistent metric names |
| **Low** | `6` | Ambiguous `server.js` paths, minor line-range mismatches, typos (`CollabSession.js`, `SVG/HTML CSRF`) |

---

## Critical Issues (`CR-01` – `CR-02`)

### CR-01 — Ownership Transfer vs. PATCH Collaborator Requirement Reversed (`Ch12 #8 & #14`)
- **Severity**: **Critical**
- **Workbook Location**: Part 1 Answer Key — Chapter 12, `#8` (`line 911`) & `#14` (`line 917`)
- **Original Claim**:
  - `#8`: "`PATCH /documents/:id/share/:userId` rejects `'owner'` (or only alters `'viewer' | 'commenter' | 'editor'` roles)..."
  - `#14`: "Looking at `shareRoutes.js:139-167` + `ownership.js`, ownership transfer operates on existing collaborators (requiring the recipient `userId` to already exist in `doc.collaborators`, otherwise returning `404`/`400`), preventing accidental transfers to arbitrary non-collaborator accounts."
- **Actual Repository Evidence**:
  - `backend/src/routes/shareRoutes.js:106,117-127` (`PATCH /:id/share/:userId`): explicitly allows `["viewer", "commenter", "editor", "owner"]`, requires `req.params.userId` to already exist in `doc.collaborators` (`lines 117-118`, `404 Collaborator not found`), and calls `transferOwnership()` when `role === "owner"`. `frontend/src/ShareModal.js:80` uses this `PATCH` route.
  - `backend/src/routes/shareRoutes.js:139,156-160` (`POST /:id/transfer-ownership`): comment literally states `// The recipient must be an existing user (a collaborator or not).` It only verifies `await User.findById(target)` (`404 Recipient not found`), allowing transfer to any existing registered user regardless of collaborator membership.
- **Correct Interpretation**: Both `PATCH` (`role: "owner"`) and `POST /transfer-ownership` invoke `ownership.js`'s atomic aggregation swap (`transferOwnership`). The distinction is that **`PATCH` requires an existing collaborator**, whereas **`POST /transfer-ownership` works for any existing `User` ("a collaborator or not")**.
- **Recommended Correction**: Rewrite `Ch12 #8` and `Ch12 #14` to reverse the restriction accurately as implemented in `shareRoutes.js:100-167`.

### CR-02 — Modification Challenge 15 Targets Dead Code (`presenceService.js`) and Already-Implemented Metrics
- **Severity**: **Critical**
- **Workbook Location**: Part 3 — Modification Challenge 15 (`lines 1607-1628`)
- **Original Claim**: Directs learners to modify `backend/src/services/presenceService.js` (`lines 1-44`) as active infrastructure and asks them to "expose `active_collab_rooms` + `active_sockets` static gauges on `/metrics`".
- **Actual Repository Evidence**:
  - Grep across `backend/`, `frontend/`, and `qa/` shows **zero imports** of `presenceService.js` (`NO_REFERENCES_TO_PRESENCE_SERVICE`). Live presence uses `broadcastPresence()` via `io.in(documentId).fetchSockets()` (`collaborationSocket.js:102-113`).
  - `backend/src/server.js:119` **already exposes** `metrics.set("collab_active_rooms", collab.activeRooms())`.
  - `backend/src/sockets/collaborationSocket.js:260,392` **already tracks** `metrics.add("socket_connections", 1)` / `-1`.
- **Correct Interpretation**: Only the `io.fetchSockets()` fallback warning metric (`socket_presence_fetch_timeouts_total` or `collab.presence_failed` fallback tracking) in `collaborationSocket.js:102-113` represents a genuine enhancement; `presenceService.js` is dead legacy code and room/socket gauges already exist.
- **Recommended Correction**: Remove `presenceService.js` from Files Likely to Change, note that `collab_active_rooms` and `socket_connections` are already exposed on `/metrics`, and refocus Challenge 15 strictly on `collaborationSocket.js` `broadcastPresence()` fallback resilience + observability tests.

---

## High Issues (`HI-01` – `HI-05`)

### HI-01 — Wrong Environment Variable Named for `COOKIE_SAMESITE=none` Guard
- **Severity**: **High**
- **Workbook Location**: Part 1 Answer Key Ch 15 `#17` (`line 986`), Part 5 Mock 2 (`line 1957`), Part 7 `#45` (`lines 2344, 2486`) & `#96` (`lines 2405, 2547`)
- **Original Claim**: "`COOKIE_SECURE=true` (`https` only) is mandatory whenever `COOKIE_SAMESITE=none`... `productionProblems()` fails closed at startup" (and `#96`: "`COOKIE_SAMESITE=none` is set without `COOKIE_SECURE=1`").
- **Actual Repository Evidence**:
  - `backend/src/config/production.js:14`: `if (String(env.COOKIE_SAMESITE).toLowerCase() === "none" && env.TLS_TERMINATED !== "1") problems.push("COOKIE_SAMESITE=none needs HTTPS (set TLS_TERMINATED=1 only when TLS is actually terminated in front of the backend)")`
  - `backend/src/services/sessions.js:16`: `const secure = () => prod() || process.env.COOKIE_SECURE === "1" || sameSite() === "none"` (so `sessions.js` automatically enables `Secure` whenever `SameSite=none`, while `productionProblems()` enforces **`TLS_TERMINATED=1`**).
- **Correct Interpretation**: `productionProblems()` fails closed unless **`TLS_TERMINATED=1`** accompanies `COOKIE_SAMESITE=none`; it does not inspect `COOKIE_SECURE`.
- **Recommended Correction**: Replace `COOKIE_SECURE=true`/`1` with **`TLS_TERMINATED=1`** in Ch15 `#17`, Mock 2, Part 7 `#45` & `#96`.

### HI-02 — Fabricated Constructor Property Names in `CollabSession` (`Ch09 #14`)
- **Severity**: **High**
- **Workbook Location**: Part 1 Answer Key — Chapter 09 `#14` (`line 851`)
- **Original Claim**: Lists constructor properties `docId`, `socket`, `onState`, `onError`, `ydoc`, `ytext`, `epoch`, `generation`, `needsPush`, `inflight`, `inFlightSend`, `outbox`, `batchTimer`, `retryTimer`, `retryIdx`, `antiEntropyTimer`, `blocked`, `canEdit`, `destroyed`.
- **Actual Repository Evidence** (`frontend/src/lib/collabSession.js:27-89`):
  - Exact constructor fields (`lines 29-51`, `_newDoc`, and `line 68`): `socket`, `documentId` (not `docId`), `h` (handlers object—`onState`/`onError` are not properties), `epoch`, `role`, `synced`, `inflight`, `needsPush`, `outbox`, `batchTimer`, `retryTimer`, `retryIndex` (not `retryIdx`), `idleWaiters`, `destroyed`, `firstSyncDone`, `generation`, `antiEntropyMs`, `resyncTimer`, `_newDoc()` initializes `ydoc` + `_onLocal`, and `aeTimer` (`line 68`).
  - `inFlightSend` does not exist; `canEdit` and `ytext` are ES6 getters (`lines 84-89`); `blocked` is assigned in `start()`/`_send()`.
- **Correct Interpretation**: Six property names in `#14` are inaccurate relative to lines 27–52.
- **Recommended Correction**: Update Ch09 `#14` to list the exact properties assigned in `constructor(socket, documentId, handlers = {})` (`lines 29-51`) and `_newDoc()` (`lines 95-103`).

### HI-03 — False Claim That Version Restore Resets `collabMaterializedSeq` & `collabHeadSeq`
- **Severity**: **High**
- **Workbook Location**: Part 2 Navigation Challenge 6 (`line 1183`) & Part 5 Mock Interview 6 (`line 2026`)
- **Original Claim**: Inside `POST /:id/versions/:n/restore`, `fencing.guardedUpdate` *"clears materialized/head seqs"* (`Nav 6`) / *"reset `collabMaterializedSeq`/`collabHeadSeq`"* (`Mock 6`).
- **Actual Repository Evidence**:
  - `backend/src/routes/versionRoutes.js:176-182`: passes update `{ content, snippet: snippetOf(content), wordCount: s.words, $inc: { restoreCount: 1 } }`. Neither `collabMaterializedSeq` nor `collabHeadSeq` is touched by restore.
  - Instead, `collabService.startEpochLocked` deletes `< newEpoch` `CollabUpdate` rows (`line 375`), and on the first `loadRoom` in the new epoch (`collabService.js:98-107`), `rows.length === 0` triggers seeding at `seq = 1` and updates `{ collabMaterializedSeq: 1 }` (`line 106`) via `fencing.guardedUpdate` (`$max collabHeadSeq: 1` during `"seed-claim"`).
- **Correct Interpretation**: Restore isolation relies on `{ documentId, epoch }` namespaces; `collabMaterializedSeq` is reset cleanly on first epoch seed in `loadRoom` (`collabService.js:106`), not inside `versionRoutes.js:180`.
- **Recommended Correction**: Remove `"clears/resets materialized/head seqs"` from both `versionRoutes.js` explanations and cite `loadRoom` (`collabService.js:106`) seeding `seq = 1`.

### HI-04 — Modification Challenge 8 Misses Pre-Existing Filters & Cites Nonexistent CSS File
- **Severity**: **High**
- **Workbook Location**: Part 3 — Modification Challenge 8 (`lines 1449-1467`)
- **Original Claim**: Instructs adding `filter` state (`"all" | "owned" | "shared" | "starred"`), comparing `doc.owner === user._id`, and editing `frontend/src/styles/Dashboard.module.css`.
- **Actual Repository Evidence**:
  - `frontend/src/DocumentsDashboard.js:28,30,58-100,152-160`: **already implements** `filter` (`"all" | "owned" | "shared" | "starred"`), `counts`, and `AppSidebar` navigation. Only inline pill buttons above the toolbar/grid are absent.
  - Stylesheet is `frontend/src/styles/DocumentsDashboard.module.css` (`line 28`)—`Dashboard.module.css` does not exist.
  - ID extraction uses `const myId = userIdOf(user)` (`line 70`).
- **Correct Interpretation**: Implementing `filter` state from scratch duplicates existing code; only top-bar pill mirrors bound to existing `[filter, setFilter, counts]` are needed.
- **Recommended Correction**: Replace `Dashboard.module.css` with `DocumentsDashboard.module.css`, reference existing `filter` state / `counts` / `userIdOf(user)`, and scope the task to mirroring `AppSidebar` filters as toolbar pills above the grid.

### HI-05 — Debugging Simulation 13 Treats Already-Fixed `LoginPage.js` Fallbacks as Missing
- **Severity**: **High**
- **Workbook Location**: Part 4 — Debugging Simulation 13 (`lines 1859-1876`)
- **Original Claim**: Lists `"Missing fallback prompt or blocked-script state handling in LoginPage.js"` as a possible current cause and `"render explicit fallback guidance in LoginPage.js"` as remediation, plus cites non-existent `GET /api/auth/nonce`.
- **Actual Repository Evidence**:
  - `frontend/src/LoginPage.js:17,52-62,104-128`: **already renders** explicit alerts for `state === "failed"` (script failed to load + reload button), `state === "blocked"` (`AdBlocker/Brave Shields` + `window.location.origin` Authorized JavaScript origins checklist), and `state === "unconfigured"` (`REACT_APP_GOOGLE_CLIENT_ID`).
  - Nonce endpoint in `backend/src/routes/authRoutes.js:22` is **`POST /auth/nonce`** (not `GET /api/auth/nonce`).
- **Correct Interpretation**: While User Request #1's pre-fix screenshot showed an unclickable blank screen, the current repository already includes full fallback UI in `LoginPage.js`—making the simulation describe pre-fix historical behavior as current remediation.
- **Recommended Correction**: Reclassify Sim 13 explicitly as a **Confirmed Historical Local Issue (Fallback UI Now Implemented in `LoginPage.js`)**, fix `POST /auth/nonce`, and distinguish environmental causes (`REACT_APP_GOOGLE_CLIENT_ID` unset, blocked GSI, un-whitelisted origin) from pre-fix UI absence.

---

## Medium Issues (`ME-01` – `ME-14`)

### ME-01 — Seven Non-Existent `/api/` Route Prefix References
- **Severity**: **Medium**
- **Workbook Location**: `lines 1386, 1492, 1687, 1828, 1852, 1872, 2305` (and `line 927` Ch13 `#2`)
- **Original Claim**: References `/api/export/:id/txt`, `/api/export/:id/pdf`, `GET /api/comments/:docId`, `POST /api/documents/:id/share`, `GET /api/documents`, `GET /api/auth/nonce`, `GET /api/documents/:foreignDocId`, and Nginx proxying `/api`.
- **Actual Repository Evidence**: `backend/src/server.js:142-147` mounts routers directly at `/auth`, `/documents`, `/comments`, `/export`. `deploy/nginx-lb.conf:32-58` proxies `/export/` and `/` directly without `/api/`. And `commentRoutes.js:118` uses `/:documentId` (not `/:docId`).
- **Recommended Correction**: Remove all `/api/` prefixes across Challenges 5 & 10, Simulations 3, 11, 12, 13, Ch13 `#2`, and Assessment `#6`.

### ME-02 — Frontend `indexedText()` Uses `"\u0000"`, Not `"\uFFFC"`
- **Severity**: **Medium**
- **Workbook Location**: Part 1 Ch14 `#6` (`line 953`), Ch15 `#9` (`line 978`), Ch16 `#7` (`line 998`), Part 4 Sim 4 (`lines 1699, 1707`), Part 5 Mock 8 (`line 2064`), Part 6 MM 6 (`lines 2227, 2237`), Part 7 `#22` (`line 2321, 2463`)
- **Original Claim**: Claims both backend `indexText()` and frontend `indexedText()` (`rangeHighlight.js`) map non-string embeds to `"\uFFFC"`.
- **Actual Repository Evidence**: `backend/src/services/textStats.js:2` and `collabService.js:450` use `EMBED = "\uFFFC"`, whereas `frontend/src/lib/rangeHighlight.js:13` explicitly uses **`"\u0000"`** (`typeof op.insert === "string" ? op.insert : "\u0000"`). Furthermore, `frontend/src/TextEditor.js:825` constructs browser `quote` with `q.getText(...)`, whereas `collabService.js:466` uses `indexText(room.ytext)`.
- **Recommended Correction**: State accurately that both placeholders occupy length `1` index slot (`"\uFFFC"` in backend `indexText`/`textStats`, `"\u0000"` in frontend `indexedText`), and clarify `TextEditor.js:825` vs `collabService.js:466`.

### ME-03 — Modification Challenge 7 Ignores Existing `MAX_COMMENT = 4000` Truncation
- **Severity**: **Medium**
- **Workbook Location**: Part 3 — Modification Challenge 7 (`lines 1426-1446`)
- **Original Claim**: Proposes enforcing `MAX_COMMENT_LEN = 2000` with `400` without mentioning any existing backend limit.
- **Actual Repository Evidence**: `backend/src/routes/commentRoutes.js:10-14` already defines `const MAX_COMMENT = 4000` and silently slices `.slice(0, MAX_COMMENT)` in `cleanText()`.
- **Recommended Correction**: Direct learners to inspect `commentRoutes.js:10-14`, align on either `4000` (`MAX_COMMENT`) or an explicit documented reduction, and replace silent slicing with strict length validation returning `400`.

### ME-04 — Modification Challenge 10 Uses `"Letter"` Paper Format Instead of `"A4"`
- **Severity**: **Medium**
- **Workbook Location**: Part 3 — Modification Challenge 10 (`line 1504`)
- **Original Claim**: `page.pdf({ format: "Letter", landscape, ... })` and suggests JSON `{ html, landscape }` on `POST /render`.
- **Actual Repository Evidence**: `backend/src/services/pdfRenderCore.js:67` uses `format: "A4"` matching `pdfService.js:9` (`@page { size: A4; }`); `renderer/server.js:26` strictly rejects non-`text/html` `Content-Type` with `415`.
- **Recommended Correction**: Keep `format: "A4"` and recommend `?landscape=1` query parameter or header on `POST /render` (preserving `text/html` contract) plus updating `@page { size: A4 landscape; }` if CSS `@page` overrides Puppeteer.

### ME-05 — Navigation Challenge 3 Lists Redis `WAIT 10000` & Wrong Function `notifyCommentsChanged`
- **Severity**: **Medium**
- **Workbook Location**: Part 2 — Navigation Challenge 3 (`lines 1098, 1106`)
- **Original Claim**: Mentions `notifyCommentsChanged` in `collaborationSocket.js` and describes locks as `SET NX PX 15000, WAIT 10000`.
- **Actual Repository Evidence**: Function is `notifyChanged` inside `backend/src/routes/commentRoutes.js:28`. `coordination.js:27` uses `LOCK_WAIT_MS = 10000` as a JS retry deadline loop, NOT Redis's synchronous replication `WAIT` command.
- **Recommended Correction**: Change `WAIT 10000` → `LOCK_WAIT_MS = 10000` acquire timeout, and reference `commentRoutes.js:28` (`notifyChanged`).

### ME-06 — Navigation Challenge 6 & 8 Route Signature Mismatches
- **Severity**: **Medium**
- **Workbook Location**: Part 2 — Navigation Challenge 6 (`line 1171`) & Navigation Challenge 8 (`line 1215`)
- **Original Claim**: Cites `POST /:documentId/versions/:versionNumber/restore` and `GET /:id/export` (`format === "pdf"`).
- **Actual Repository Evidence**: `versionRoutes.js:154` is `POST /:id/versions/:n/restore`; `exportRoutes.js:36,51,97` defines `GET /:id/pdf`, `GET /:id/docx`, `GET /:id/markdown`.
- **Recommended Correction**: Update both route signatures to match Express route definitions verbatim.

### ME-07 — `Ch12 #4`: Wrong Status Code (`500` vs `503`) When `GOOGLE_CLIENT_ID` Undefined
- **Severity**: **Medium**
- **Workbook Location**: Part 1 Answer Key — Chapter 12 `#4` (`line 907`)
- **Original Claim**: "`authRoutes.js:31-46` fails closed—returning HTTP `500` / error..."
- **Actual Repository Evidence**: `backend/src/routes/authRoutes.js:35` returns HTTP **`503`** (`{ message: "Google sign-in is not configured" }`).
- **Recommended Correction**: Change `HTTP 500` → `HTTP 503`.

### ME-08 — `Ch12 #13`: `retryLater()` Misattributed to `join-document` `transient` Flag
- **Severity**: **Medium**
- **Workbook Location**: Part 1 Answer Key — Chapter 12 `#13` (`line 916`)
- **Original Claim**: "`retryLater()` handles server-side transient startup/DB unavailability errors during `join-document` (`transient` flag)..."
- **Actual Repository Evidence**: `frontend/src/TextEditor.js:458-487` comments explicitly state `retryLater()` handles **transport refusals/disconnects** (`"io server disconnect"` or `!socket.active` on `connect_error`). Neither `collaborationSocket.js` nor `collabSession.js` has a `transient` flag.
- **Recommended Correction**: Replace with exact behavior from `TextEditor.js:458-487`.

### ME-09 — `Ch16 #15`: Wrong `FENCE_LOST` Code & Catcher Scope
- **Severity**: **Medium**
- **Workbook Location**: Part 1 Answer Key — Chapter 16 `#15` (`line 1006`)
- **Original Claim**: "caught in `collaborationSocket.js` / `collabService.js` (`stale` / retryable lock loss) and `versionRoutes.js` / REST handlers (`409 Conflict` / retry)."
- **Actual Repository Evidence**: `collabService.js:282-295,314-319` catches `FENCE_LOST` and returns `{ ok: false, code: "persist" }` (never `"stale"`). `collaborationSocket.js` does not catch `FENCE_LOST`. `versionRoutes.js:145,217` returns `409`.
- **Recommended Correction**: Clarify `collabService.js` returns `code: "persist"` (triggering client retry) and `versionRoutes.js` returns `409`.

### ME-10 — `Part 7 #98` & Mock Setup: `docker-compose.ha.yml` Auto-Sets `chmod 400` on Keyfile
- **Severity**: **Medium**
- **Workbook Location**: Part 7 Question & Answer `#98` (`lines 2407, 2549`)
- **Original Claim**: Forgettinghost `chmod 400 deploy/ha/mongo-keyfile` causes `mongo1`–`mongo3` in `docker-compose.ha.yml` to abort startup.
- **Actual Repository Evidence**: `docker-compose.ha.yml:20` mounts `./deploy/ha:/ha:ro` and executes `cp /ha/mongo-keyfile /data/keyfile && chmod 400 /data/keyfile && chown mongodb:mongodb /data/keyfile && exec docker-entrypoint.sh mongod ...` inside the container entrypoint itself.
- **Recommended Correction**: Scope Scenario `#98` to bare-metal `mongod --keyFile` deployments (or explain why `docker-compose.ha.yml:20` explicitly handles `/data/keyfile` permissions internally while host `chmod 400` protects host file confidentiality per `RUNBOOKS.md`).

### ME-11 — Simulation 12 Cites Non-Existent Metric `collab_flush`
- **Severity**: **Medium**
- **Workbook Location**: Part 4 — Debugging Simulation 12 (`line 1852`)
- **Original Claim**: "Logs / Metrics to Inspect: ... `collab_flush` count per request."
- **Actual Repository Evidence**: `backend/src/` contains zero occurrences of `collab_flush` (`listFlush.test.js:23` measures `histograms.lock_wait_ms.count`).
- **Recommended Correction**: Replace `collab_flush` with `histograms.lock_wait_ms.count` (`coordination.js:85` + `listFlush.test.js:23`).

### ME-12 — Simulation 6 Remediation Assumes Unimplemented Re-Sync on `onForbidden`
- **Severity**: **Medium**
- **Workbook Location**: Part 4 — Debugging Simulation 6 (`line 1745`)
- **Original Claim**: "Verify `TextEditor.js` disables Quill (`q.enable(false)`) and re-syncs from server state upon `onForbidden` / `'role-changed'` so Bob's screen stops showing rejected optimistic edits."
- **Actual Repository Evidence**: `frontend/src/TextEditor.js:447-450` sets `editableRef.current = false; quill.disable()` (and `:495-502` on `"role-changed"`). Neither triggers an automatic reload/reset overwriting local un-pushed Quill edits—an improvement note should be labeled as a proposed enhancement, not current code.
- **Recommended Correction**: Clarify that `TextEditor.js` disables further editing (`quill.disable()`), and reloading or calling `sync()`/`GET /documents/:id` would be required if discarding optimistic un-synced DOM text is desired.

### ME-13 — Simulation 9 Omits Client-Side `navigator.locks` Multi-Tab Serialization
- **Severity**: **Medium**
- **Workbook Location**: Part 4 — Debugging Simulation 9 (`lines 1790-1805`)
- **Original Claim**: Implies concurrent tabs rely solely on `409` grace / future `BroadcastChannel` coordination.
- **Actual Repository Evidence**: `frontend/src/AuthContext.js:19` already serializes same-browser multi-tab refreshes client-side via `navigator.locks.request("ode-refresh", fn)`.
- **Recommended Correction**: Note `navigator.locks` (`AuthContext.js:19`) handles typical browser concurrency, making Sim 9 apply when `navigator.locks` is unavailable or external HTTP latency exceeds `REFRESH_GRACE_MS` (`10 s`).

### ME-14 — Minor API/Test Mismatches (`Ch09 #10`, `Ch09 #16`, `Ch10 #4 & #10`, `Ch11 #8`, `Ch13 #3 & #5`)
- **Severity**: **Medium**
- **Workbook Locations**: Lines `847, 853, 863, 869, 889, 928, 930`
- **Details & Corrections**:
  1. `Ch09 #10` (`line 847`): Method is `lockContext.run(documentId, lock, fn)` storing `{ lost, fence, enforced }`, not `runWithLock(docId, token, fn)`.
  2. `Ch09 #16` (`line 853`): `EditorStatus.js:18` renders `"Offline · changes kept"`, not `"Saving paused / Offline — edits saved locally"`.
  3. `Ch10 #4` (`line 863`): `frontend/nginx.conf:15,17,22` uses `expires 1y; add_header Cache-Control "public, immutable";` and `"no-cache"` (not `no-store`/`must-revalidate`).
  4. `Ch10 #10` (`line 869`): `genLagMs` (`backend/load/lib.js:80-81`) tracks **load generator** lag only (`eld-hook.js` writes backend ELD to `$ODE_ELD_FILE.<pid>`).
  5. `Ch11 #8` (`line 889`): `qa/stack-smoke.js:3,48-59` routes exclusively through Nginx LB and polls `/metrics`, never direct backend ports.
  6. `Ch13 #3` (`line 928`): Index is `{ documentId: 1, versionNumber: 1 }`, not `epoch/versionNumber`.
  7. `Ch13 #5` (`line 930`): Shutdown flag is `state.shuttingDown` (`backend/src/server.js:68`), not `stopping`.

---

## Low Issues (`LO-01` – `LO-06`)

### LO-01 — Sixteen Unqualified `server.js:...` Citations
- **Severity**: **Low**
- **Workbook Locations**: Lines `667, 670, 673, 743, 744, 906, 930, 942, 1642, 1652, 1880, 1884, 2470, 2481, 2536, 2542, 2571`
- **Evidence**: Repo has both `backend/src/server.js` and `renderer/server.js`.
- **Correction**: Prefix each with `backend/src/server.js:...`.

### LO-02 — `PAGE_HEIGHT = 1056` and `GAP = 32` Line Range (`Ch10 #11` & `Part 7 #56`)
- **Severity**: **Low**
- **Workbook Locations**: `lines 870, 2502` (`Ch06 #10` prose notes 11" US Letter vs `TextEditor.js:668` `"A4-style page rhythm"`)
- **Evidence**: `PAGES_MIN_WIDTH = 880` is on `TextEditor.js:61`, whereas `PAGE_HEIGHT = 1056` and `GAP = 32` live inside `useEffect` at `TextEditor.js:677-678`.
- **Correction**: Cite `TextEditor.js:677-678` for `PAGE_HEIGHT` and `GAP`, and mention `TextEditor.js:668`'s `"A4-style page rhythm"` comment.

### LO-03 — Wrong File Casing `CollabSession.js:45-48` (`Sim 1`)
- **Severity**: **Low**
- **Workbook Location**: `line 1638`
- **Evidence**: Actual filename is `frontend/src/lib/collabSession.js`.
- **Correction**: Change `CollabSession.js:45-48` → `collabSession.js:45-48`.

### LO-04 — Typo `"sockjs.uuid"` (`Ch02 #11`)
- **Severity**: **Low**
- **Workbook Location**: `line 694`
- **Evidence**: `frontend/package.json:57-59` configures `"sockjs": { "uuid": "^11.1.1" }`.
- **Correction**: Format as nested override `sockjs > uuid`.

### LO-05 — Question Typos (`Part 7 #59` and `#73`)
- **Severity**: **Low**
- **Workbook Location**: `lines 2363, 2377`
- **Evidence**: `#59` asks for `"the SVG/HTML CSRF constant"` (should be `"HTTP header / JS CSRF constant"`); `#73` asks which regex `"triggers automatic [REDACTED] scrubbing"` whereas `logger.js:18` deletes matching keys rather than substituting `"[REDACTED]"`.
- **Correction**: Fix phrasing in `#59` and `#73`.

### LO-06 — Navigation Challenge 10 Implies Separate Error Screen on `access-revoked`
- **Severity**: **Low**
- **Workbook Location**: `line 1281`
- **Evidence**: `TextEditor.js:504` triggers `goHome()` (`toast.error` + `navigate("/")`), rather than staying on an access-revoked error card.
- **Correction**: Write `"redirects immediately to / with an error toast"` in Nav 10.
