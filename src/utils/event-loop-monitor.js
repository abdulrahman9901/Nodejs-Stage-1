/**
 * Lightweight Event Loop Lag Monitor (Session 3 — Slide 16).
 * Measures how late a periodic timer fires to detect synchronous main-thread blocking.
 * Calls .unref() so the background monitor never prevents graceful process exit.
 */
export function startEventLoopMonitor({
  intervalMs = 1000,
  warnThresholdMs = 50,
  onLag = (lagMs) =>
    console.warn(`[EVENT LOOP WARNING] Main thread blocked for ${lagMs.toFixed(1)}ms!`),
} = {}) {
  let lastTick = performance.now();

  const interval = setInterval(() => {
    const now = performance.now();
    const elapsed = now - lastTick;
    const lagMs = Math.max(0, elapsed - intervalMs);

    if (lagMs > warnThresholdMs) {
      onLag(lagMs);
    }

    lastTick = now;
  }, intervalMs);

  interval.unref();

  return {
    stop() {
      clearInterval(interval);
    },
  };
}

// Run directly in terminal: node src/utils/event-loop-monitor.js
const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));
if (isDirectRun) {
  console.log("[S03] Starting Event Loop Lag Monitor (interval=200ms, warnThreshold=50ms)...");
  const monitor = startEventLoopMonitor({ intervalMs: 200, warnThresholdMs: 50 });

  // Simulate a 350ms synchronous CPU block on the main V8 thread
  setTimeout(() => {
    console.log("[S03] Simulating 350ms synchronous CPU block...");
    const start = performance.now();
    while (performance.now() - start < 350) {
      // Intentional busy-wait to trigger Event Loop lag
    }
    setTimeout(() => {
      monitor.stop();
      console.log("[S03] Monitor stopped cleanly.");
    }, 300);
  }, 250);
}
