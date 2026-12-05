import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

function isPrime(n) {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) {
    if (n % i === 0) return false;
  }
  return true;
}

/**
 * BAD (Reference): Synchronous CPU loop blocks the single-threaded Event Loop until finished.
 */
export function countPrimesBlocking(limit) {
  let count = 0;
  for (let n = 2; n <= limit; n++) {
    if (isPrime(n)) count++;
  }
  return count;
}

/**
 * TODO(student): Right now this runs synchronously in one blocking loop,
 * starving the Event Loop so concurrent timers cannot fire!
 * Refactor it to process numbers in chunks of `chunkSize` and yield to
 * the Event Loop between chunks using:
 *   await new Promise((resolve) => setImmediate(resolve));
 */
export async function countPrimesNonBlocking(limit, chunkSize = 2000) {
  let count = 0;
  for (let n = 2; n <= limit; n++) {
    if (isPrime(n)) count++;
  }
  return count;
}

/**
 * TODO(student): In Pure ESM ("type": "module"), CommonJS `__dirname` does NOT exist!
 * Use `fileURLToPath(new URL("../../package.json", import.meta.url))` and
 * `readFile(pkgPath, "utf8")` from `node:fs/promises` to return the parsed JSON object.
 */
export async function readPackageJsonAsync() {
  return {};
}

/**
 * TODO(student): Simulate an asynchronous MongoDB document query and sanitize the result:
 * 1. Yield to the Event Loop: await new Promise((resolve) => setImmediate(resolve));
 * 2. Use Modern JS object destructuring (`const { _id, passwordHash, ...safeFields } = rawDoc`)
 *    to strip `_id` and `passwordHash`.
 * 3. Return `{ id: String(_id), ...safeFields }` so Primary Key `id` and Foreign Keys (`workspaceId`) are preserved!
 */
export async function fetchAndSanitizeMongoDocument(rawDoc) {
  return rawDoc;
}

// Run directly in terminal: node src/demos/blocking-fix.js
const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));
if (isDirectRun) {
  console.log("[S03] Demo 1: Blocking loop (watch heartbeat freeze)");
  let blockingTicks = 0;
  const t1 = setInterval(() => blockingTicks++, 5);
  const c1 = countPrimesBlocking(200_000);
  clearInterval(t1);
  console.log(`  Blocking count=${c1}, heartbeat ticks during work=${blockingTicks}`);

  console.log("[S03] Demo 2: Non-blocking chunked loop (heartbeat stays alive once fixed)");
  let nonBlockingTicks = 0;
  const t2 = setInterval(() => nonBlockingTicks++, 5);
  const c2 = await countPrimesNonBlocking(200_000, 5000);
  clearInterval(t2);
  console.log(`  Non-blocking count=${c2}, heartbeat ticks during work=${nonBlockingTicks}`);

  const pkg = await readPackageJsonAsync();
  console.log(`[S03] Pure ESM readPackageJsonAsync -> ${pkg.name} (type: ${pkg.type})`);

  const safeDto = await fetchAndSanitizeMongoDocument({
    _id: "65f1a2b3c4d5e6f7a8b9c0d1",
    name: "Sara Ahmed",
    email: "sara@afaaq.com",
    passwordHash: "$2b$10$secretHashShouldNeverLeak",
    workspaceId: "ws_101",
  });
  console.log("[S03] Async MongoDB DTO sanitization ->", safeDto);
}
