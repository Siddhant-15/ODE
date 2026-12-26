# Docs / Online Document Editor (ODE) — Quick Reference Guide

## 1. Architecture at a Glance
- **Frontend**: React `18.3.1` + React Router `7.0.1` + Quill `2.0.3` + `quill-cursors` `4.1.0` + Yjs `13.6.33` + `socket.io-client` `4.8.1` (`transports: ["websocket"]`).
- **Backend**: Node `22` + Express `5.2.1` + Socket.IO `4.8.3` (`@socket.io/redis-adapter` `8.3.0`) + Yjs `13.6.29` + Mongoose `9.3.0` (`w: "majority"`, `journal: true`, `readConcern: "majority"`).
- **Coordination**: In-process queue + Redis `SET ode:lock:<id> NX PX 15000` (`redis` standalone / `ioredis` Sentinel) + MongoDB monotonic `collabFence` + partial unique `{ documentId, epoch, seq }`.
- **Isolated PDF Renderer**: `renderer/server.js` (`puppeteer-core` `25.16.0` + Chromium) behind `render-proxy` on `internal: true` Docker network (JS off, `data:`-only, `--host-resolver-rules`, optional `unshare -n`).

## 2. Essential Commands
| Task | Command |
|---|---|
| Run backend | `cd backend && npm install && npm start` |
| Run frontend | `cd frontend && npm install && PORT=3001 npm start` |
| No-DB E2E harness | `cd frontend && npm run build && cd ../backend && node test/e2e-server.js` |
| Backend unit tests | `cd backend && npm test` (single: `node --test test/converters.test.js`) |
| Real DB/Redis integration | `cd backend && MONGOD_BIN=/path/to/mongod npm run test:integration` |
| Frontend tests & build | `cd frontend && CI=true npx react-scripts test --watchAll=false && CI=true npm run build` |
| Version index migration | `cd backend && node scripts/migrate-version-index.js --apply --renumber` |
| Docker Compose stack | `docker compose up -d --build --wait` (`:8080` web, `:8081` API) |
| HA Compose overlay | `docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d` |

## 3. Critical File Map
- **Auth & Sessions**: `frontend/src/AuthContext.js`, `LoginPage.js`, `lib/api.js` ↔ `backend/src/routes/authRoutes.js`, `services/sessions.js`, `middleware/auth.js`, `models/{User,Session,AuthNonce}.js`.
- **Realtime Collab**: `frontend/src/TextEditor.js`, `lib/collabSession.js`, `lib/yQuill.js` ↔ `backend/src/sockets/collaborationSocket.js`, `services/{collabService,coordination,fencing,lockContext}.js`, `models/CollabUpdate.js`.
- **Sharing & Roles**: `frontend/src/ShareModal.js` ↔ `backend/src/routes/shareRoutes.js`, `services/{access,ownership}.js`, `middleware/documentAccess.js`.
- **Comments**: `frontend/src/components/SidePanel.js`, `lib/commentAnchor.js` ↔ `backend/src/routes/commentRoutes.js`, `models/Comment.js`, `collabService.resolveComments`.
- **Versions & Drafts**: `frontend/src/components/{HistoryPanel,VersionViewer,RecoveryDialog}.js`, `lib/drafts.js` ↔ `backend/src/routes/versionRoutes.js`, `services/{versionService,diffService}.js`, `models/Version.js`.
- **Exports**: `backend/src/routes/exportRoutes.js`, `services/{deltaConverters,pdfService,pdfRenderCore}.js`, `renderer/server.js`.
- **Ops & Health**: `backend/src/server.js` (`/health`, `/ready`, `/metrics`), `config/production.js`, `utils/{logger,metrics,tokenBucket,clientAddress}.js`, `RUNBOOKS.md`.

## 4. Key Invariants & Operational Red Flags
1. **Never return `403` to non-members** → `withDocumentAccess` returns `404` to hide document existence.
2. **Never ack before MongoDB majority write** → `collabService` runs `assertHolder(claim)` → `CollabUpdate.create` → `assertHolder(commit, w:"majority")` and `discardRoom` on any error.
3. **Never reuse `Y.Doc` across restores** → `Document.restoreCount` bumps the epoch; `CollabSession.reset(newEpoch)` creates a clean `Y.Doc`.
4. **Never store JWTs in `localStorage`** → `liveToken` lives in JS RAM; `__Secure-ode_rt` cookie is `HttpOnly`, `Path=/auth`, CSRF-guarded via `X-ODE-CSRF: 1`.
5. **`GET /ready` returning `503`**: Check MongoDB majority (2/3) and Redis primary/Sentinel (`-failover-abort-no-good-slave`).

*Full textbook: [`COMPLETE_PROJECT_ENGINEERING_HANDBOOK.md`](COMPLETE_PROJECT_ENGINEERING_HANDBOOK.md) & [`docs/engineering-handbook/README.md`](docs/engineering-handbook/README.md).*
