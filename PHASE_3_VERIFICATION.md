# Phase 3 verification - real-time collaboration hardening

## 1. Architecture: Yjs with a thin Quill binding
The shared text is a `Y.Text` named `content`; its delta format is identical to Quill's, so the editor UI is unchanged. Yjs (a CRDT) was chosen over
server-side operational transforms because concurrent and offline edits merge deterministically on every replica, updates are idempotent and
commutative (duplicates and reordering are harmless), and no central transform server or per-client revision numbering is needed.

- Server: one in-memory `Y.Doc` per active document, rebuilt from the `CollabUpdate` log. Per-document in-process lock (single instance only).
- Client: `CollabSession` owns the `Y.Doc`; `yQuill.bindQuill` forwards user changes into `Y.Text` and applies remote changes to Quill as deltas (never replacing the document).
- `Document.content` (Quill delta JSON) is a materialised view of the `Y.Text`; dashboard, export, comments and version history keep reading it.

## 2. Persistence
Every accepted client update is stored in `CollabUpdate {documentId, epoch, update:Buffer}` before it is acknowledged or relayed. If the write fails, the room is discarded
(memory never runs ahead of the database) and the client gets `code:"persist"` and retries. After a backend restart the room is rebuilt from the log, so acknowledged edits survive.
Duplicate updates are detected (the Yjs `update` event does not fire), acknowledged, and neither stored nor relayed.

## 3. Synchronization
Events: `join-document` -> `{ok, role, restoreCount}`; `yjs-sync {documentId, epoch, stateVector}` -> `{ok, epoch, update, stateVector}`; `yjs-update {documentId, epoch, update}` -> `{ok:true}`
or `{ok:false, code: forbidden|stale|rate|persist|invalid|error|not-joined}`. Server pushes `yjs-update`, `users-present`, `cursor-update`, `access-revoked`, `role-changed`, `document-deleted`, `document-restored`.
`sync()` is the universal retry: send the state vector, apply the server diff, push whatever the server is missing. The UI shows "Saved" only when the server has acknowledged everything (no in-flight updates, nothing queued).

## 4. Compaction and snapshot strategy
- Compaction merges the update log into a single row (`Y.mergeUpdates`, insert merged, then delete the old `_id`s) every `COLLAB_COMPACT_EVERY` (100) updates and when the last editor leaves.
- Materialisation writes the Quill delta to `Document.content` on a debounce (`COLLAB_MATERIALIZE_MS`, 1000 ms) and synchronously before any content read (routes, list, checkpoint, restore).
- Revision snapshots are immutable `Version` rows from the Phase 2 policy: autosave (>= `VERSION_MIN_INTERVAL_MS`, 5 min), session end, pre-restore, checkpoint, restore. Numbering starts at 1.

## 5. Offline behaviour and recovery
Editing stays enabled offline; the banner says edits are kept and merge on reconnect. On reconnect the session runs `sync()` and both sides converge.
A local draft is written (400 ms throttle) only while edits are unconfirmed and cleared only after server acknowledgement. If the tab crashes while offline, the draft is offered on next open.
Recover and Discard stay explicit. A draft stores `baseHash` and a bounded `baseContent`; if the server moved on, "Merge my changes" does a three-way rebase (draft vs its base, transformed onto current server text),
so a colleague's newer edits are kept, after a "Before recovering local draft" checkpoint. Drafts without a stored base fall back to the Phase 2 "Recover anyway" replace-with-checkpoint behaviour.
Limit: unsent edits live in tab memory plus the localStorage draft only.

## 6. Restore and epochs
Restore increments `restoreCount` (the epoch), discards the room and old-epoch log rows, and seeds the new epoch from the restored content; the pre-restore content survives as an immutable Version.
Stale clients get `code:"stale"`, stash unsaved edits as a draft, and start a fresh `Y.Doc`; old-epoch updates can never be merged back.

## 7. Migration of legacy Phase 2 documents
No migration script. The first load of a document with no log rows seeds the `Y.Text` from `Document.content` (or `"\n"` if empty) using the default sanitising `applyDelta`, appends a trailing newline if missing, and persists the seed as the first row.
Old clients calling `save-document` receive `{ok:false, code:"upgrade"}`.

## 8. Security behaviour
- Authorization re-read from MongoDB at join, on every update, on role change, on member removal and on document deletion; periodic sweep; share routes await `io.revalidateDocument`.
- Revoked users are evicted (`access-revoked`) and cannot read or write through an existing socket; viewers/commenters are rejected server-side (`forbidden`) even if the client is tampered with.
- Helmet headers, CORS allow-list, 1 MB JSON limit, express-rate-limit (global, auth, create, share, export, write routes; `/health` exempt), socket token buckets (connect, update, cursor), JSON 404/500 without stacks.
- Logger drops fields matching token/password/secret/authorization/cookie/content/data/update/delta/ops/text/credential/email; strings truncated to 200 chars.

## 9. Commands and results (WORKING TREE)
| Command | Result |
|---|---|
| `cd backend && npm test` | 78 pass, 0 fail (fake in-memory models, not MongoDB) |
| `cd backend && MONGOD_BIN=/home/claude/tools/mongo/bin/mongod node --test test/integration/mongo.test.js` | 23 pass, 0 fail, 0 skipped (real mongod 7.0.34) |
| `cd frontend && CI=true npx react-scripts test --watchAll=false` | 32 pass (3 suites) |
| `cd frontend && CI=true npm run build` | Compiled successfully |
| `node qa/browser-smoke.js` (fresh harness) | 32 pass, 0 fail |
| `node qa/browser-smoke-phase2.js` (fresh harness) | 51 pass, 0 fail |

Browser coverage: concurrent typing in two browsers, offline vs online merge, backend restart, crash while offline then draft merge, viewer read-only, role downgrade live, member removal redirect, re-share, restore with another editor connected, history/compare, drafts, dashboard/sharing/comments/outline/find-replace/exports, 390 px mobile layout.

## 10. STAGED-PACKAGE verification
Performed from a clean staged copy (tar with exclusions of node_modules, build, .git, .env, .e2e-session.json, logs), then `npm ci` in backend (PUPPETEER_SKIP_DOWNLOAD=1) and frontend:
backend `npm test` 78/78; real MongoDB suite 23/23 (0 skipped); frontend 32/32; `CI=true npm run build` compiled successfully; original smoke 32/32; Phase 2 smoke 51/51 (fresh harness each).
The staged copy's node_modules, build output and generated session file were removed before zipping. The ZIP itself was then extracted and diffed against the working tree (see final report); tests were not re-run from the extracted ZIP.

## 11. Limitations and untested items
- Single backend instance only (in-process lock, in-memory rooms); horizontal scaling needs a shared lock/pub-sub.
- Browser smokes ran on the in-memory harness, not on MongoDB; MongoDB behaviour is covered by the 23 integration tests (one mongod version, 7.0.34, local conda-forge build).
- Version-number index non-unique; compare is text-only; comment anchors drift under concurrent edits.
- PDF export, Google sign-in, Docker and real multi-machine networks untested. A ShareModal role dropdown for the new PATCH endpoint is not built (API only).
- Mutation testing of the per-update role revalidation was not done. Merge-recovery relies on a stored base up to ~200k characters; larger documents fall back to replace-with-checkpoint.
