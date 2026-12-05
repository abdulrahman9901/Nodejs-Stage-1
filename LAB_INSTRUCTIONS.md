# Student Lab — Session 3: Event Loop, Blocking Code, Pure ESM & MongoDB DTOs

> **Module**: Stage 1 — Core Runtime Engineering  
> **Lab Branch**: `student/s03-event-loop-and-esm-lab`  
> **Estimated Duration**: ~45–60 minutes  
> **Prerequisites**: Node.js v20.18+, Git  

---

## Part A: Fail-Fast Env Validator (~10 min)
1. Open `src/config/env-validator.js`.
2. Throw an `Error` containing `"Missing required environment variables"` if `DATABASE_URL` or `JWT_SECRET` is missing.
3. Fix the `||` falsy bug using Nullish Coalescing (`??`) so `TIMEOUT_MS: "0"` evaluates to `0` (not `5000`!).
4. Freeze the returned config object using `Object.freeze()`.

## Part B: Predict 5-Step Event Loop Execution Priority (~10 min)
1. Open `src/demos/event-loop-order.js`.
2. Read `runEventLoopDemo()` carefully (notice the 5 calls inside `setImmediate`: `runSyncStart`, `setTimeout(..., 0)`, `Promise.resolve().then(...)`, `process.nextTick(...)`, and `runSyncEnd`).
3. Fix `getExpectedEventLoopOrder()` so it returns all **5 labels** in the **exact** order Node.js executes them.
4. Run `node src/demos/event-loop-order.js` to verify your prediction against the live Node.js runtime!

## Part C: Unblock the Event Loop & Pure ESM File Loading (~15–20 min)
1. Open `src/demos/blocking-fix.js`.
2. Refactor `countPrimesNonBlocking(limit, chunkSize = 2000)` so it processes numbers in chunks of `chunkSize` and yields back to the Event Loop between chunks using `await new Promise((resolve) => setImmediate(resolve))`.
3. Implement `readPackageJsonAsync()` using Pure ESM (`new URL("../../package.json", import.meta.url)` + `fileURLToPath`) and `readFile` from `node:fs/promises` (no `__dirname` and no `readFileSync`!).

## Part D: Async MongoDB Document & PK/FK DTO Sanitization (~10 min)
1. In `src/demos/blocking-fix.js`, implement `fetchAndSanitizeMongoDocument(rawDoc)`:
   - Yield to the Event Loop (`await new Promise((resolve) => setImmediate(resolve))`) to simulate non-blocking database TCP I/O.
   - Use Modern JS object destructuring (`const { _id, passwordHash, ...safeFields } = rawDoc`) to strip `_id` and `passwordHash`.
   - Return `{ id: String(_id), ...safeFields }` so Primary Key `id` and Foreign Keys (`workspaceId`) are preserved without leaking secrets.

---

## Verify
Run the automated test suite and live CLI demos:

```bash
npm test                             # All 7/7 tests must pass (1 base + 6 S03)
node src/demos/event-loop-order.js   # Prints canonical 5-step Event Loop order
node src/demos/blocking-fix.js       # Compares 0 heartbeat ticks (blocking) vs live ticks (chunked) + Pure ESM + DTO
node src/utils/event-loop-monitor.js # Optional: observes live Event Loop Lag warning (>50ms)
```
