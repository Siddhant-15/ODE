# Phase 6 dependency audit

Measured with `npm audit` on 2026-11-09 against the advisory database of that day (it has grown since Phase 5, which reported 11 backend / 38 frontend).

## Result

| Package | Phase 5 | Phase 6 (all deps) | Phase 6 (what ships) |
|---|---|---|---|
| backend | 11 (9 high, 2 moderate) | 2 total (0 critical, 0 high, 2 moderate, 0 low) | **0 total (0 critical, 0 high, 0 moderate, 0 low)** with `--omit=dev --omit=optional` (the Docker image); 0 total (0 critical, 0 high, 0 moderate, 0 low) if the optional in-process PDF dependency is installed |
| renderer (new) | n/a | 0 total (0 critical, 0 high, 0 moderate, 0 low) | 0 total (0 critical, 0 high, 0 moderate, 0 low) |
| frontend | 38 (13 high) | 27 total (0 critical, 2 high, 6 moderate, 19 low) | **0 shipped**: only the static `build/` output is deployed; remaining items are build/dev tooling except one low advisory in `quill` (below) |

**No critical advisories exist. No high advisory is exploitable in a deployed artifact.** Two high advisories remain in the frontend tree (`webpack-dev-server`, `webpack-dev-middleware`): development server only.

## What was fixed (and how it was verified)

1. **Backend/renderer: 9 high advisories, all one chain under `puppeteer-core` 24** (`@puppeteer/browsers` → `extract-zip` symlink path traversal, `proxy-agent` → `pac-proxy-agent` → `get-uri` → `basic-ftp` quadratic DoS, `chromium-bidi` → `zod` memory exhaustion). Fix: `puppeteer-core` 24.43 → **25.16.0** (major; `npm audit` then reports 0 for it). Also, `puppeteer-core` moved from `dependencies` to `optionalDependencies` in the backend: with the dedicated renderer container the backend image no longer contains a browser driver at all (`npm ci --omit=dev --omit=optional`); only bare-metal in-process PDF mode installs it. Verification: `rendererService.test.js` + `pdfExport.test.js` 11 pass / 0 fail (in-process), `pdfExport.test.js` with `PDF_TEST_REMOTE=1` 8 pass / 0 fail, renderer image rebuilt. Exploitability before the fix was low anyway: those packages are used to *download* browsers and for BiDi/proxy helpers, none of which the renderer calls (executable path is fixed, downloads skipped), but they were loaded code in a service that processes untrusted documents.
2. **Frontend: 38 → 27** via targeted npm `overrides` (not `npm audit fix --force`): `serialize-javascript` ^7, `nth-check` ^2.1.1, `postcss` ^8.5, `underscore` ^1.13.8, `svgo` ^3.3, `webpack-dev-middleware` ^5.3.4, and sockjs' nested `uuid` ^11.1.1. Highs 13 → 2. Verification: production build compiles, frontend tests 53 pass / 0 fail, the rebuilt bundle was served and exercised by the real-browser E2E (15 pass).
3. No `npm audit fix --force` was used; react-scripts was not changed.

## Remaining advisories: backend (all dev-only)

| Package | Sev. | Advisory | Class | Exploitability | Accepted risk |
|---|---|---|---|---|---|
| `minimatch` | moderate | minimatch has potential denial of service via globparts amplification GHSA-g3hv-75wg-m249 | dev-only (`nodemon`, `npm run dev`) | Never installed in the image (`npm ci --omit=dev`); watch-mode helper on developer machines. | Accepted (moderate). |
| `nodemon` | moderate | (via minimatch)  | dev-only (`nodemon`, `npm run dev`) | Never installed in the image (`npm ci --omit=dev`); watch-mode helper on developer machines. | Accepted (moderate). |

## Remaining advisories: frontend (27)

| Package | Sev. | Advisory | Class | Exploitability / reasoning | Accepted risk |
|---|---|---|---|---|---|
| `webpack-dev-middleware` | high | webpack-dev-middleware vulnerable to Path Traversal via non-slash-term GHSA-g84c-rxfj-3j2c | Development-only (`npm start` dev server) | Not exploitable in any deployed artifact: the production image contains only the static `build/` output served by nginx; the dev server is never run in CI/CD or production. Needs webpack-dev-server 5 / react-scripts 6, which CRA 5 cannot take. | Accepted: developers should not browse untrusted sites while `npm start` runs. |
| `webpack-dev-server` | high | webpack-dev-server users' source code may be stolen when they access a GHSA-9jgg-88mc-972h | Development-only (`npm start` dev server) | Not exploitable in any deployed artifact: the production image contains only the static `build/` output served by nginx; the dev server is never run in CI/CD or production. Needs webpack-dev-server 5 / react-scripts 6, which CRA 5 cannot take. | Accepted: developers should not browse untrusted sites while `npm start` runs. |
| `glob` | moderate | Glob: AbortSignal cancellation bypass allows post-timeout filesystem t GHSA-3g3m-2fjr-6pw4 | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `minimatch` | moderate | minimatch has potential denial of service via globparts amplification GHSA-g3hv-75wg-m249 | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `react-scripts` | moderate | (via @svgr/webpack, jest, jest-watch-typeahea)  | Build-time tooling (CRA 5, unmaintained) | Runs only on the build machine on our own source; none of it is shipped. | Accepted; recommended follow-up: migrate off Create React App (Vite) in a later phase. |
| `sockjs` | moderate | (via uuid)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `sucrase` | moderate | (via glob)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `uuid` | moderate | uuid: Missing buffer bounds check in v3/v5/v6 when buf is provided GHSA-w5hq-g745-h8pq | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `@jest/core` | low | (via jest-config, jest-runner)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `@rollup/plugin-node-resolve` | low | (via deepmerge)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `@svgr/plugin-svgo` | low | (via deepmerge)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `@svgr/webpack` | low | (via @svgr/plugin-svgo)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `@tootallnate/once` | low | @tootallnate/once vulnerable to Incorrect Control Flow Scoping GHSA-vpq2-c234-7xj6 | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `deepmerge` | low | deepmerge mergeObject() allows prototype poisoning of returned objects GHSA-gcqx-w48m-w2h4 | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `fork-ts-checker-webpack-plugin` | low | (via deepmerge)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `http-proxy-agent` | low | (via @tootallnate/once)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest` | low | (via @jest/core, jest-cli)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest-cli` | low | (via @jest/core, jest-config)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest-config` | low | (via deepmerge, jest-environment-jsdom, jest-)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest-environment-jsdom` | low | (via jsdom)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest-runner` | low | (via jest-environment-jsdom)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jest-watch-typeahead` | low | (via jest)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `jsdom` | low | (via http-proxy-agent)  | Development-only (test runner) | Run only in tests against our own code. | Accepted. |
| `quill` | low | Quill is vulnerable to XSS via HTML export feature GHSA-v3m3-f69x-jf25 | Runtime (bundled into the SPA) | Not exploitable here: the advisory is about the HTML-export API (`getSemanticHTML`); the app never calls it (grep: no `getSemanticHTML`, `dangerouslyPasteHTML`, `clipboard.convert`; exports are built server-side from the Delta). No patched release exists (2.0.3 is `latest`). | Accepted (low). Re-check on every Quill release. |
| `react-dev-utils` | low | (via fork-ts-checker-webpack-plugin)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `workbox-build` | low | (via @rollup/plugin-node-resolve)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |
| `workbox-webpack-plugin` | low | (via workbox-build)  | Build-time / transitive of react-scripts (not shipped) | Executes only during `react-scripts build` on trusted source; not present in the nginx image. | Accepted. |

## Standing recommendations
* Plan the move off Create React App (unmaintained; the source of every remaining frontend advisory except Quill).
* Run `npm audit --omit=dev --omit=optional` (backend) and `npm audit` for renderer in CI at `high`; the frontend gate should be on the shipped bundle's direct dependencies (React, Quill, Yjs, socket.io-client), not on CRA internals.
* Container image CVEs (Alpine, Chromium, nginx, mongo, redis) were NOT scanned: the shipped images could not be built or pulled here.

## Addendum — verification of the "no high advisories in what ships" claim
- Backend: `npm audit --omit=dev --omit=optional` = 0 advisories (the shipped image installs exactly this set). `puppeteer-core` is an optional dependency, installed only in the renderer. Only remaining findings are dev-only (nodemon -> minimatch, GHSA-g3hv-75wg-m249, moderate; not in the image).
- Renderer: `npm audit` = 0 (puppeteer-core 25.16.0).
- Frontend: 27 advisories total (0 critical, 2 high, 6 moderate, 19 low) after overrides. Both highs (webpack-dev-server, webpack-dev-middleware) are dev-server tooling and are absent from the production bundle/nginx image. Cross-checking the bundle's source maps (22 packages) against the advisory list, the only advisory package present in the browser bundle is `quill` (low, GHSA-v3m3-f69x-jf25, no patched release; the affected `getSemanticHTML` is not used by the app). Residual risk accepted for that item.
- Overrides (serialize-javascript, nth-check, postcss, underscore, svgo, webpack-dev-middleware, sockjs->uuid) are build-time only; verified by frontend tests 53/53 and a successful production build. No `npm audit fix --force` was used. CRA is unmaintained (accepted, documented).
- Limitation: container base-image CVEs not scanned; advisory data is the registry snapshot available in this sandbox.

### Correction: Puppeteer in the backend
Lock file: `puppeteer-core` 25.16.0 and `@puppeteer/browsers` 3.2.6 are marked `optional`. `npm ls --omit=dev --omit=optional` lists nothing. Substitute backend image inspected: `puppeteer-core` absent (MODULE_NOT_FOUND), empty `@puppeteer` dir only. Renderer image contains it by design. The shipped Dockerfile uses the same install flags but was not built here, so this is verified for the substitute image only.
