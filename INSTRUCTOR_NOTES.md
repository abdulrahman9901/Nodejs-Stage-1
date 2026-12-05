# Instructor Explain Guide — Session 4 (Merged): Core Primitives, Streams, Raw HTTP & Express.js Fundamentals

> **Branch**: `instructor/s04-streams-and-express-routing`  
> **Student Lab Branch**: `student/s04-streams-and-express-lab`  
> **Estimated Session Duration**: ~120 minutes (2 hours)

---

## 2-Hour Live Teaching Flow

### Part 1: Node.js Core Primitives & Raw `node:http` (60 min)

1. **Buffers & Memory Safety (15 min) — `src/core/primitives.js`**
   - Explain why Buffers exist outside V8's UTF-16 string heap.
   - Show why `"مرحبا".length === 5` vs `Buffer.byteLength("مرحبا", "utf-8") === 10` (and `"🚀"` = `2` vs `4` bytes) and how `.length` truncates HTTP `Content-Length`.
   - Show `createSafeZeroBuffer(size)` using `Buffer.alloc(size)` (zero-filled) vs `Buffer.allocUnsafe(size)` (uninitialized memory).

2. **EventEmitter Lifecycle & Leak Prevention (15 min) — `AuditEventBus`**
   - Walk through `this.once("ready", ...)` for one-time initialization, `this.on("audit", ...)` for pub/sub decoupling, and `this.on("error", ...)` to prevent unhandled EventEmitter crashes.
   - Demonstrate `subscribeScoped(eventName, handler)` returning `() => this.off(eventName, handler)` to prevent listener leaks.

3. **Streams, `Transform` & Backpressure (15 min) — `node src/demos/backpressure-and-transform.js`**
   - Run `node src/demos/backpressure-and-transform.js` live:
     - `createPiiRedactingTransform()` inside `pipeline()` redacting emails and `Bearer` tokens chunk-by-chunk.
     - Backpressure demo (`highWaterMark: 16`, `slowWriter.write()` returning `false`, pausing until `'drain'`).

4. **Raw `node:http` Streaming Server (15 min) — `npm run dev` / `node src/core/raw-http-stream.js`**
   - Test endpoints with `curl.exe`:
     - `curl.exe -i http://localhost:3000/api/v1/greeting` (exact UTF-8 `Content-Length`)
     - `curl.exe -i -H "Accept-Encoding: gzip" --compressed http://localhost:3000/api/v1/export` (`pipeline()` + `createGzip()`)
     - `curl.exe -i -X POST http://localhost:3000/api/v1/ingest -H "Content-Type: application/json" -d "{\"task\":\"Learn Streams\"}"` (`readJsonBodyWithLimit(req, 1024)` returning `201`, `400`, or `413`)
     - `curl.exe http://localhost:3000/api/v1/audit`

---

### Part 2: Transitioning to Express.js Routing & Middleware (60 min)

5. **Why Express? `app.js` vs `server.js` (15 min) — `npm run start:express`**
   - Contrast manual `readJsonBodyWithLimit` in `raw-http-stream.js` with `app.use(express.json())` in `src/app.js`.
   - Explain why `createApp()` lives in `src/app.js` while `app.listen()` lives in `src/server.js` (zero-port-conflict testability).

6. **Correlation-ID Middleware (10 min) — `src/middlewares/request-context.js`**
   - Show `requestContextMiddleware`: reads `req.headers["x-request-id"]` or generates `crypto.randomUUID()`, sets `X-Request-Id` response header, and calls `next()`.

7. **Nested Routers (`mergeParams`) & `ERR_HTTP_HEADERS_SENT` (20 min)**
   - Walk through `src/routes/workspace-router.js` mounting `createTaskRouter()` with `{ mergeParams: true }` on `/:workspaceId/tasks`.
   - Walk through `src/routes/task-handler.js` showing how missing `return` on `res.status(422).json(...)` triggers `ERR_HTTP_HEADERS_SENT`.

8. **404 Catch-All, 4-Arg Error Middleware & Verification (15 min)**
   - Show the 404 catch-all and 4-argument `(err, req, res, _next)` error handler in `src/app.js` catching malformed JSON (`400 BAD_JSON`).
   - Run `npm test` — all **13/13 tests** must pass (1 in `tests/base.test.js` + 8 in `tests/s04.test.js` + 4 in `tests/s04-express.test.js`).
