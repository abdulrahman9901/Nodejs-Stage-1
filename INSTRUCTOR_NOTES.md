# Instructor Explain Guide — Session 3: Modern Node.js, Event Loop & Pure ESM

> **Branch**: `instructor/s03-event-loop-and-esm`  
> **Student Lab Branch**: `student/s03-event-loop-and-esm-lab`  
> **Slide Deck**: `Session_03_Modern_Nodejs_Event_Loop_and_ESM_v2.pptx`  
> **Estimated Live Demo Flow**: ~90 minutes  

---

## Live Demos (~1.5h Session Flow)

### 1. Event Loop Priority — 5-Step Execution Order (`node src/demos/event-loop-order.js`)
- Run the script live in the terminal to prove the exact 5-step Node.js execution order:
  1. `Start (Synchronous)` — V8 Call Stack
  2. `End (Synchronous)` — V8 Call Stack completes before any async queue drains
  3. `process.nextTick (Microtask)` — Highest-priority Node.js microtask queue
  4. `Promise.then (Microtask)` — Standard V8 Promise microtask queue
  5. `Timeout Callback (0ms Timer)` — Timers phase (Macrotask queue)
- **Key ESM Teaching Point**: Explain why `runEventLoopDemo()` wraps the calls inside `setImmediate()` — in Pure ESM (`"type": "module"`), top-level module evaluation executes inside a Promise microtask, so starting inside a fresh macrotask tick guarantees canonical `process.nextTick` → `Promise.then` ordering.

### 2. Blocking vs. Non-Blocking Chunking, Pure ESM & MongoDB DTO Sanitization (`node src/demos/blocking-fix.js`)
- **Demo 1 vs. Demo 2 (CPU Starvation vs. Chunking)**:
  - Show `countPrimesBlocking(200_000)` freezing the 5ms `setInterval` heartbeat (`heartbeat ticks during work=0`).
  - Show `countPrimesNonBlocking(200_000, 5000)` yielding via `await new Promise((resolve) => setImmediate(resolve))` so concurrent timers and HTTP requests keep firing.
- **Demo 3 (Pure ESM File Resolution)**:
  - Walk through `readPackageJsonAsync()`: no CommonJS `__dirname` or `fs.readFileSync`; uses `fileURLToPath(new URL("../../package.json", import.meta.url))` + `readFile(..., "utf8")` from `node:fs/promises`.
- **Demo 4 (Async MongoDB I/O & PK/FK DTO Sanitization — Slides 8–10)**:
  - Walk through `fetchAndSanitizeMongoDocument(rawDoc)`: simulates non-blocking DB network I/O, maps MongoDB's `_id` (Primary Key) to `id`, strips `passwordHash` using Modern JS object rest (`const { _id, passwordHash, ...safeFields } = rawDoc`), and preserves Foreign Keys (`workspaceId`).

### 3. Fail-Fast Env Config & Nullish Coalescing (`src/config/env-validator.js`)
- Explain fail-fast startup validation (`DATABASE_URL`, `JWT_SECRET`).
- Compare `Number(source.TIMEOUT_MS) || 5000` (BUG: `"0"` becomes `5000`) vs. `Number(source.TIMEOUT_MS ?? 5000)` (preserves `0`).
- Explain why `Object.freeze()` protects runtime config from accidental mutation.

### 4. Native Node.js Tooling & Event Loop Lag Monitor (`package.json` & `src/utils/event-loop-monitor.js`)
- Highlight zero-dependency scripts in `package.json`:
  - `npm run dev` → `node --watch --watch-path=src --env-file-if-exists=.env src/server.js`
  - `npm start` → `node --env-file-if-exists=.env src/server.js`
- Run `node src/utils/event-loop-monitor.js` live to demonstrate Slide 16's Event Loop Lag Monitor (`performance.now()`, `lagMs > 50` warning, and `interval.unref()` so the monitor never blocks graceful exit).

---

## Student Lab Briefing (4 Parts on `student/s03-event-loop-and-esm-lab`)

- **Part A (`src/config/env-validator.js`)**: Fail-fast check for `DATABASE_URL` & `JWT_SECRET`, fix `||` falsy bug with `??`, and `Object.freeze()` the returned config.
- **Part B (`src/demos/event-loop-order.js`)**: Predict the exact 5-step execution order in `getExpectedEventLoopOrder()`.
- **Part C (`src/demos/blocking-fix.js`)**: Refactor `countPrimesNonBlocking()` to yield via `setImmediate()` and implement Pure ESM `readPackageJsonAsync()`.
- **Part D (`src/demos/blocking-fix.js`)**: Implement `fetchAndSanitizeMongoDocument(rawDoc)` to translate `_id` → `id`, strip `passwordHash`, and preserve Foreign Keys (`workspaceId`).

---

## Verification

Run `npm test` — all **7/7 tests** must pass (1 in `tests/base.test.js` + 6 in `tests/s03.test.js`).
