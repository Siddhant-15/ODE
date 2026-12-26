# Phase 4 - Checkpoint B verification (NOT the final Phase 4 release)

Working-tree results (this checkpoint; the clean-staged-copy run is recorded in the final section):

| Command | Result |
|---|---|
| `cd backend && npm test` | 90 pass, 0 fail (in-memory models) |
| `MONGOD_BIN=... node --test test/integration/mongo.test.js test/integration/versionIndex.test.js` | 29 pass (real mongod 7.0.34) |
| `MONGOD_BIN=... node --test test/integration/cluster.test.js` | 18 pass (real mongod + real redis-server 7.0.15 + two backend processes); run twice before the last two tests were added, once after |
| `cd frontend && CI=true npx react-scripts test --watchAll=false` | 42 pass |
| `CI=true npm run build` | Compiled successfully |
| `node qa/browser-smoke.js` | 32 pass |
| `node qa/browser-smoke-phase2.js` | 51 pass |
| `node qa/browser-smoke-cluster.js` | 31 pass (two real backends, two SPAs) |

Design notes are in `HANDOFF.md` (Phase 4 state). Not yet done: Checkpoint C (see HANDOFF).

## Clean staged-copy run (performed)
A clean copy was staged (excluding node_modules, build output, build-cluster-*, .env, .git, session tokens, logs, stray wheels), then `npm ci` in backend and frontend, and from THAT copy:
backend 90/90; real MongoDB + version-index + two-instance cluster suites 47/47 (0 skipped); frontend 42/42; build compiled; original smoke 32/32; Phase 2 smoke 51/51; cluster browser smoke 31/31.
The ZIP was then extracted and diffed against the staged tree; the suites were not re-run from the extracted ZIP.
