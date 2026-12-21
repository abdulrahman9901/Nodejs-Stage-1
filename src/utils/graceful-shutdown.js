/**
 * TODO(student): Implement production SIGTERM / SIGINT graceful shutdown orchestrator:
 * 1. Guard against duplicate signals with a closure boolean `isShuttingDown`:
 *    if already shutting down, return `{ executed: false, signal, forced: false }`.
 * 2. Immediately call `onStateChange("draining")` if provided (flips `/ready` to 503).
 * 3. Start a `setTimeout` safety deadline (`timeoutMs`, default 10000ms):
 *    if drain hangs past `timeoutMs`, call `onForceExit(signal)` if provided and resolve
 *    `{ executed: true, signal, forced: true }`. Always `clearTimeout` in `finally`.
 * 4. Drain in-flight HTTP requests FIRST (`server.close(cb)` wrapped in a Promise).
 * 5. Disconnect the database pool SECOND (`await prisma.$disconnect()` if available).
 * 6. Return `{ executed: true, signal, forced: false }`.
 */
export function createGracefulShutdown({
  server,
  prisma,
  timeoutMs = 10_000,
  onStateChange,
  onForceExit,
}) {
  void server;
  void prisma;
  void timeoutMs;
  void onStateChange;
  void onForceExit;

  return async function shutdown(signal = "SIGTERM") {
    void signal;
    throw new Error("TODO(student): Implement createGracefulShutdown()");
  };
}
