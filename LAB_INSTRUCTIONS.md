# Student Lab — Session 11: Pagination Engine, Dynamic Filtering & Graceful Shutdown

## Setup
```bash
npm install
npm test
```
> Notice that tests start **failing** on the S11 challenges while S10 Clean Architecture modules (`auth`, `workspaces`, `uploads`) and health probes are already wired. Your goal is to turn all **9/9 tests** green!

---

## Part A: Pagination Engine, Sort Whitelisting & Dynamic Filtering (~25 min)
Open `src/modules/tasks/query-engine.js` and implement:

1. **`parsePaginationParams({ page = 1, limit = 10, sortBy = "createdAt", order = "desc" } = {})`**:
   - Coerce `page` as a positive integer (default `1`, minimum `1`).
   - Coerce `limit` as a positive integer (default `10`, minimum `1`, **maximum `100`** to prevent `?limit=99999999` OOM DoS attacks!).
   - Compute `skip = (page - 1) * limit` and `take = limit`.
   - Whitelist `sortBy` against `["createdAt", "title", "priority", "status"]` (fallback to `"createdAt"`).
   - Normalize `order` (`"asc"` if strictly `"asc"`, otherwise `"desc"`).

2. **`parseTaskFilters({ status, priority, minPriority, maxPriority, search } = {})`**:
   - Whitelist `status` (case-insensitive) against `["TODO", "IN_PROGRESS", "DONE"]`.
   - Parse `priority`, `minPriority`, and `maxPriority` as finite integers (omit invalid/non-numeric values).
   - Trim `search`, cap length to `100` characters, and omit empty strings.

3. **`runPaginatedQuery(findManyFn, countFn, params)`**:
   - Parse pagination and filters, and pass `{ ...pagination, filters }` to both functions.
   - Execute `findManyFn` and `countFn` **in parallel** using `Promise.all()`.
   - Compute `totalPages = Math.ceil(totalDocs / pagination.limit) || 1`.
   - Return `{ items, filters, meta: { page, limit, totalDocs, totalPages, hasNextPage, hasPrevPage } }`.

---

## Part B: Production `SIGTERM` Graceful Shutdown & Readiness Drain (~20 min)
Open `src/utils/graceful-shutdown.js` and implement `createGracefulShutdown({ server, prisma, timeoutMs = 10000, onStateChange, onForceExit })`:

1. **Idempotency Guard**: Use a closure flag `let isShuttingDown = false`. If already shutting down, return `{ executed: false, signal, forced: false }`.
2. **Readiness Transition**: Immediately invoke `onStateChange("draining")` (if provided) so `GET /ready` flips to `503 SERVICE_UNAVAILABLE`.
3. **Ordered Drain**:
   - **FIRST**: Drain in-flight HTTP requests via `server.close(...)`.
   - **SECOND**: Disconnect the database connection pool via `await prisma.$disconnect()` (if provided).
   - Return `{ executed: true, signal, forced: false }`.
4. **Force-Exit Safety Timeout**: Race the drain against a `setTimeout(..., timeoutMs)` fallback (cleared in `finally`). If the timeout wins, invoke `onForceExit(signal)` (if provided) and resolve `{ executed: true, signal, forced: true }`.

---

## Verify
1. Run `npm test` — all **9/9 tests** must pass!
2. Start the server (`npm run dev`) and import `postman/TaskHub_Session_11.postman_collection.json` to test `/health`, `/ready`, pagination, dynamic filtering, and OOM limit capping live.
3. Compare your solution against the instructor branch when finished:
   ```bash
   git diff student/s11-pagination-and-shutdown-lab..instructor/s11-pagination-and-shutdown
   ```
