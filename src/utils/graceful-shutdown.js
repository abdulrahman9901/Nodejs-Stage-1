import { APP_EVENTS } from "./event-bus.js";

/**
 * Production SIGTERM / SIGINT graceful shutdown orchestrator (Factory + Closure pattern):
 * - In production (`src/server.js`), receives the real `http.Server`, `prisma` client,
 *   `eventBus`, and readiness callback so Kubernetes/load balancers immediately stop routing traffic.
 * - In unit tests (`tests/s11.test.js`), receives lightweight mocks to verify order,
 *   idempotency, readiness transition, event emissions, and force-timeout fallback.
 */
export function createGracefulShutdown({
  server,
  prisma,
  eventBus = null,
  timeoutMs = 10_000,
  onStateChange,
  onForceExit,
}) {
  let isShuttingDown = false;

  return async function shutdown(signal = "SIGTERM") {
    // 1. Guard against duplicate signals (e.g., Ctrl+C pressed twice or repeated SIGTERM)
    if (isShuttingDown) {
      return { executed: false, signal, forced: false };
    }
    isShuttingDown = true;

    // 2. Flip readiness probe to "draining" (503) & notify EventEmitter subscribers
    if (typeof onStateChange === "function") {
      onStateChange("draining");
    }
    eventBus?.emit(APP_EVENTS.SHUTDOWN_STARTED, { signal });

    // 3. Safety deadline: if a hung keep-alive socket blocks `server.close()`, force exit.
    //    Cleared in `finally` below so it never leaks on normal shutdown.
    let timer;
    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(() => {
        eventBus?.emit(APP_EVENTS.SHUTDOWN_FORCED, { signal, timeoutMs });
        if (typeof onForceExit === "function") {
          onForceExit(signal);
        }
        resolve({ executed: true, signal, forced: true });
      }, timeoutMs);
    });

    // 4. Graceful drain sequence: HTTP server FIRST, database pool SECOND
    const drainPromise = (async () => {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });

      if (prisma && typeof prisma.$disconnect === "function") {
        await prisma.$disconnect();
      }

      eventBus?.emit(APP_EVENTS.SHUTDOWN_COMPLETED, { signal });
      return { executed: true, signal, forced: false };
    })();

    try {
      return await Promise.race([drainPromise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
      await eventBus?.dispose?.();
    }
  };
}
