# Student Lab — Session 4 (Merged): Core Primitives, Streams, Raw HTTP & Express.js

## Setup
```bash
npm install
```

---

## Phase 1: Core Node.js Primitives & Raw HTTP (`src/core/primitives.js`) (~30 min)
Open `src/core/primitives.js` and complete all `// TODO(student)` items:

1. **UTF-8 Buffer Length (`getUtf8ContentLength`)**:
   - Fix `text.length` (which counts UTF-16 code units and truncates Arabic/emojis) using `Buffer.byteLength(text, "utf-8")`.
2. **Safe Zero-Filled Buffer (`createSafeZeroBuffer`)**:
   - Replace `Buffer.allocUnsafe(size)` with `Buffer.alloc(size)` so uninitialized memory is never exposed.
3. **EventEmitter Lifecycle & Error Handling (`AuditEventBus`)**:
   - Use `this.once("ready", ...)` to set `this.readyAt = new Date().toISOString()`.
   - Listen for `"audit"` events and push `{ timestamp: new Date().toISOString(), ...entry }` into `this.logs`.
   - Attach a safe `"error"` listener that records `err instanceof Error ? err.message : String(err)` into `this.errors`.
   - Implement `subscribeScoped(eventName, handler)` to register `handler` and return an `unsubscribe()` function that calls `this.off(eventName, handler)`.
4. **Custom `Transform` Stream (`createPiiRedactingTransform`)**:
   - Return a `Transform` stream that replaces email addresses with `[REDACTED_EMAIL]` and `Bearer <token>` with `Bearer [REDACTED_TOKEN]`.
5. **Stream Pipeline (`compressTextWithPipeline`)**:
   - Implement using `pipeline(Readable.from([inputText]), createGzip(), collect)`.
6. **Raw HTTP Request Body Stream (`readJsonBodyWithLimit`)**:
   - Read `req` chunks via `for await (const chunk of req)`, track `totalBytes`, throw an `Error` with `err.statusCode = 413` if `totalBytes > maxBytes`, assemble with `Buffer.concat(chunks)`, and `JSON.parse` (throwing `err.statusCode = 400` on invalid JSON).

---

## Phase 2: Express Routing, Middleware & Error Handling (~30 min)
1. **Correlation-ID Middleware (`src/middlewares/request-context.js`)**:
   - Set `req.requestId` to `req.headers?.["x-request-id"] || crypto.randomUUID()`.
   - Echo it back with `res.setHeader("X-Request-Id", req.requestId)` and call `next()`.
2. **Early `return` & Nested Router `mergeParams` (`src/routes/task-handler.js`)**:
   - Fix the missing `return` bug in `createTaskHandler()` that causes `ERR_HTTP_HEADERS_SENT` when `title` is empty.
   - Set `nestedRouterOptions = { mergeParams: true }` so `/api/v1/workspaces/:workspaceId/tasks` can read `req.params.workspaceId`.
3. **404 Catch-All & 4-Arg Error Middleware (`src/app.js`)**:
   - Add a 404 catch-all middleware returning status `404` and `{ success: false, errorCode: "NOT_FOUND", ... }`.
   - Add a 4-argument Express error middleware `(err, req, res, _next)` that catches malformed JSON (`err instanceof SyntaxError && err.status === 400 && "body" in err`) and returns status `400` with `errorCode: "BAD_JSON"`.

---

## Verification & Live Testing
1. Run `npm test` — all **13/13 tests** must pass (`tests/base.test.js` + `tests/s04.test.js` + `tests/s04-express.test.js`)!
2. Start the Raw HTTP server (`npm start`) and test:
   - `curl.exe -i http://localhost:3000/api/v1/greeting`
   - `curl.exe -i -H "Accept-Encoding: gzip" --compressed http://localhost:3000/api/v1/export`
   - `curl.exe -i -X POST http://localhost:3000/api/v1/ingest -H "Content-Type: application/json" -d "{\"task\":\"Learn Streams\"}"`
   - `curl.exe http://localhost:3000/api/v1/audit`
3. Start the Express server (`npm run start:express`) and test:
   - `GET http://localhost:3000/api/v1/health` (check `X-Request-Id`)
   - `POST http://localhost:3000/api/v1/workspaces/ws-1/tasks` with `{ "title": "Build API" }` (`201`)
   - `GET http://localhost:3000/api/v1/unknown` (`404 NOT_FOUND`)
