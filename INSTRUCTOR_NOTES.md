# Instructor Explain Guide — Session 11: Pagination Engine, Dynamic Filtering & Graceful Shutdown

> **Branch**: `instructor/s11-pagination-and-shutdown`  
> **Student Lab Branch**: `student/s11-pagination-and-shutdown-lab`  
> **Builds directly on**: Session 10 Clean Architecture modules (`auth`, `workspaces`, `uploads`, `tasks`)

## Setup
```bash
npm install
npm run dev
```

## Live Demos (~1.5–2h Progressive Session Flow)

### 1. Clean Architecture Continuity from S10 (`src/app.js`)
- Show how `src/app.js` stays a thin composition root: Auth, Webhooks, Workspaces (with RBAC + IDOR delete), Uploads (memory + disk + `express.static`), and now the Paginated Tasks Query Router (`GET /api/v1/tasks`) all follow `Route -> Controller -> Service -> Repository`.

### 2. Pagination, Sort Whitelisting & Dynamic Filtering (`src/modules/tasks/query-engine.js`)
- **OOM & Sort-Injection Defense (`parsePaginationParams`)**:
  - `skip = (page - 1) * limit`, capping `limit` at `100` (prevents `?limit=99999999` memory exhaustion).
  - Whitelisting `sortBy` against `["createdAt", "title", "priority", "status"]` (blocks `?sortBy=passwordHash` probing).
- **Safe Filtering & Search (`parseTaskFilters`)**:
  - Whitelist `status` (`TODO`, `IN_PROGRESS`, `DONE`), coerce numeric `priority` / `minPriority` / `maxPriority`, and bound `search` to 100 chars.
- **Parallel Query Execution (`runPaginatedQuery`)**:
  - Explain why `Promise.all([findManyFn(args), countFn(args)])` halves DB round-trip latency vs sequential `await`s, and how `meta` (`totalDocs`, `totalPages`, `hasNextPage`, `hasPrevPage`) drives frontend pagination controls.

### 3. Production Lifecycle: Health/Readiness Probes & Graceful Shutdown (`src/utils/graceful-shutdown.js`, `src/app.js`, `src/server.js`)
- **Liveness vs Readiness (`GET /health` vs `GET /ready`)**:
  - `/health` confirms the Node.js process is alive.
  - `/ready` flips from `200` to `503 SERVICE_UNAVAILABLE` the instant `SIGTERM` arrives so Docker/Kubernetes/load balancers stop routing new traffic.
  - Drain middleware on `/api` sends `503` + `Connection: close` for any new requests during shutdown.
- **Ordered Shutdown + Force-Exit Safety Net (`createGracefulShutdown`)**:
  1. Guard with `isShuttingDown` so duplicate signals never double-close resources.
  2. Notify `onStateChange("draining")` immediately.
  3. Drain in-flight HTTP requests first (`server.close()`).
  4. Disconnect the database pool second (`prisma.$disconnect()`).
  5. Enforce a `timeoutMs` safety timer (cleared in `finally`) so hung keep-alive sockets cannot stall container termination forever.

### 4. Verify Live & Automated Tests
- Import `postman/TaskHub_Session_11.postman_collection.json` and run all 6 requests.
- Run `npm test` — all tests in `tests/base.test.js` and `tests/s11.test.js` pass 100%.
