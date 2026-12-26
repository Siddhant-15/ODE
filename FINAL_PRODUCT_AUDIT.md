# FINAL PRODUCT AUDIT — Online Document Editor

Source of truth: WIP-4 (`131f50db…4a9e`) + V5 overlay (`3810c713…5c`), both unchanged. All changes below are on top of them.

**Verdict: the application is NOT claimed production ready.** Every application-level test I could run here passes, but the shipped Docker images, the HA topology on real infrastructure, TLS, Trivy, real Google sign-in and real network partitions were never verified (Phase 6 external verification was paused by the owner and is UNTESTED). One product area, team/workspace workflows, does not exist.

Labels: COMPLETE = implemented and exercised by a running test/workflow in this pass · NEEDS FIX = broken (none left open) · MISSING = not implemented · BLOCKED = cannot be verified without an external dependency.

## 1. Feature-by-feature audit
| # | Area | Status | Evidence / notes |
|---|---|---|---|
| 1 | Authentication and sessions | **COMPLETE** (Google sign-in itself: **BLOCKED**) | Code read (`authRoutes`, `sessions`, `auth` middleware). Integration `sessions` 9/9, `googleAuth` 10/10 (Google verification is stubbed in those tests), unit security tests, browser sign-in via the legacy-token exchange in every smoke. A real Google account and consent screen were never exercised. |
| 2 | Document create / edit / load / delete | **COMPLETE** | Unit + integration (`mongo` 23/23), browser smokes (edit, rename, title, duplicate, star, export, missing-document error state). Dashboard "New", delete confirmation and search were reviewed in code but **not driven in a browser in this pass**. |
| 3 | Persistence and recovery | **COMPLETE** | `cluster` 18, `disasterRecovery` 3, `listFlush` 1, `fencing` 5, `coordination` 5, `relayRecovery` 3; browser: offline edits, draft recovery, stale-draft, crash recovery, backend restart (phase 2, 51/51). |
| 4 | Real-time collaboration | **COMPLETE** | Two real browsers on two real backend instances with real MongoDB + Redis (`browser-smoke-cluster` 31/31); single-process smokes 32/32 and 51/51; `replset` 11/11, `sentinelFailover` 12/12 (process-level, not Docker). |
| 5 | Sharing, roles, permissions, ownership transfer | **COMPLETE** after fix | **Fixed:** an unrecognised role in `POST /share` was silently granted as editor. Role/permission unit tests, `ownershipTransfer` 6/6, browser: role downgrade becomes read-only live, removal ejects live, ownership transfer live. |
| 6 | Comments and comment anchors | **COMPLETE** after fixes | Resolve / re-open / delete added; live sync added; reply authors fixed (see §2). `commentAnchors` 5/5, `commentThreads` (real DB) 1/1, unit 7, frontend 8, real-browser 25/25. |
| 7 | Revision history and restore | **COMPLETE** | `versionIndex` 6/6, `mongo` suite, browser phase 2: checkpoints, compare, restore (live to other collaborators), viewer cannot restore, history grows and nothing is deleted. |
| 8 | Team / workspace workflows | **MISSING** | There is no team, workspace, organisation or project model, route or screen. The only collaboration structure is per-document sharing by email with viewer/commenter/editor roles. I did **not** build it: it is a large new feature, outside "stop expanding scope". |
| 9 | Frontend routing and navigation | **COMPLETE** | Code read (`App.js`); browser: dashboard → editor, missing document shows an error state, access revoked redirects home, escape closes dialogs. |
| 10 | Loading / empty / error / success states | **COMPLETE** (partially browser-verified) | Dashboard skeleton / error / empty / no-match states and toasts reviewed in code and covered by frontend unit tests; comment-panel empty states ("No comments yet", "No open comments") unit-tested. The dashboard error and empty states were **not** screenshotted in a browser in this pass. |
| 11 | Responsive layout and usability | **COMPLETE** with a gap | Mobile editor and history show no horizontal overflow (smokes). **Fixed:** the side-panel close button was clipped. **Not tested:** the dashboard at phone width and the new comment controls at phone width. |
| 12 | API validation and error handling | **COMPLETE** after fixes | Share endpoint: 400 for bad role/email (was granting access or a 500). Comment endpoints: 404 for malformed ids (were 500). Rate limiting covers the new write routes. |
| 13 | Security and authorization of endpoints | **COMPLETE** (application level) | Strangers always get 404, never a hint a resource exists; viewers cannot comment/resolve; only the author or owner can delete a comment; CSRF header + origin checks on cookie routes (existing, tested). No penetration test, dependency audit or external scan was run in this pass. |
| 14 | Existing tests and production build | **COMPLETE** | See §4. |

## 2. Bugs fixed
1. **Permission fail-open (P0/P1):** `POST /documents/:id/share` turned any role other than `"viewer"` into `"editor"`, and `commenter` could not be chosen at invite time. It now rejects unknown roles with 400, and the invite dialog offers "Can comment".
2. **Replies showed "Unknown user" on a real database (P1):** `replies.userId` lacked `ref: "User"`, so `populate` returned bare ids. In-memory test models hid it; found by the real-database browser test. The real-DB integration test fails without the fix (checked by temporarily reverting) and passes with it.
3. **No way to resolve or delete comments (P1):** added resolve / re-open (comment-capable roles) and delete (author or owner only); resolved threads are kept and hidden behind "Show resolved (n)".
4. **Comments did not reach other collaborators until reload (P1):** the server now emits `comments-changed` to the document room (across instances through the socket.io adapter) and open editors reload their comments.
5. **Malformed comment ids returned 500 (P2):** now 404.
6. **Side-panel close button clipped (P2):** the tab row overflowed a 300 px panel and flex squeezed the button; panel is now 336 px, tabs are tighter, the button cannot shrink.
7. **Delete confirmation could close by itself (P2):** a still-running resolve/re-open reset the confirmation; fixed. Found by the browser test.
8. **Status bar counted resolved threads (P2):** now counts open comments.
9. **Test harness (not product):** the single-process browser harness had been unable to sign in since Phase 6 sessions were introduced; it has an in-memory `Session` model again. A mistake of mine here (a duplicate `evalExpr` declaration that broke 12 unit files) was fixed by renaming, with no assertion weakened.

## 3. Important files changed
Backend: `src/routes/shareRoutes.js`, `src/routes/commentRoutes.js`, `src/models/Comment.js`, `src/server.js`. Frontend: `src/TextEditor.js`, `src/ShareModal.js`, `src/components/SidePanel.js`, `src/styles/SidePanel.module.css`, `src/styles/tokens.css`. Tests: `backend/test/helpers/fakeModels.js`, new `backend/test/commentsWorkflow.test.js`, new `backend/test/integration/commentThreads.test.js`, new `frontend/src/__tests__/commentThreads.test.js`, `share.test.js`, new `qa/browser-comments.js`. No data model changes other than three optional comment fields (`resolved`, `resolvedBy`, `resolvedAt`) and the reply `ref`; no API was removed.

## 4. Tests executed (final tree, sandbox: Node 22, local `mongod`, `redis-server`, Google Chrome)
| Suite | Result |
|---|---|
| Backend unit (`npm test`) | **124 pass, 0 fail, 0 skipped** |
| Frontend unit (`react-scripts test`) | **61 pass, 0 fail** (7 suites) |
| Frontend production build | **Compiled successfully** |
| Integration, all 18 files, real `mongod` + `redis-server` | **all pass**: cluster 18, commentAnchors 5, commentThreads 1, coordination 5, disasterRecovery 3, fencing 5, googleAuth 10, listFlush 1, mongo 23, observability 9, ownershipTransfer 6, relayRecovery 3, replset 11, sentinelClientSupervisor 1, sentinelFailover 12, sentinelPremise 1, sessions 9, versionIndex 6 |
| Browser, real two-instance cluster (`browser-smoke-cluster`) | **31/31** |
| Browser, comments (`browser-comments`, new; 2 instances, real DB) | **25/25** |
| Browser, single-process harness `browser-smoke` / `browser-smoke-phase2` | **32/32** / **51/51** |

The integration suites ran against the code as of the last backend change; later changes were frontend and CSS only. Every browser run above is on a fresh build of the final frontend.

## 5. Remaining known limitations
- No team/workspace functionality (§1, area 8). No "leave this document" action for a collaborator, and comments cannot be edited.
- The yellow highlight on commented text is the legacy background formatting; it stays visible after a thread is resolved, and I did **not** verify what happens to it after a thread is deleted. (UNTESTED)
- Dashboard "New / rename / delete / search" and phone-width dashboard and comment-panel layouts were not browser-tested in this pass.
- No accessibility audit (screen reader, keyboard-only) was done beyond labels already present.
- No load or soak testing; no dependency vulnerability scan was run in this pass.
- Browser tests ran in Chromium only.

## 6. Requires external services or infrastructure — NOT verified
| Item | Status |
|---|---|
| Real Google OAuth sign-in (`qa/google-real-verify.js`) | **BLOCKED** (needs real credentials and a consent screen) |
| Shipped Docker images (backend, renderer, frontend) built from the Dockerfiles | **UNTESTED** (the sandbox has no Docker registry access) |
| Official `mongo:7.0`, `redis:7.2-alpine`, `nginx:1.27-alpine`, `node:22-alpine` images, MongoDB init script | **UNTESTED** |
| Full HA topology (3 mongod, 3 redis, 3 sentinel, 2 backends, nginx) in containers | **UNTESTED** (process-level replset/sentinel tests pass, which is not the same thing) |
| Real network partitions (iptables), real TLS, Trivy image scan | **UNTESTED** |
| Chromium PDF export inside the hardened renderer container | **UNTESTED** (PDF export is tested with local Chrome) |
| ARM64 vs x86_64 behaviour of any shipped image | **UNTESTED** |

Phase 6 deployment verification has **not** passed.
