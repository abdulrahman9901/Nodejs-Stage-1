/**
 * Demonstrates how the Node.js Event Loop executes:
 * 1. Normal Synchronous functions & console.log() (Call Stack)
 * 2. process.nextTick() (Highest-priority Microtask Queue)
 * 3. Promises (.then / async-await) (Promise Microtask Queue)
 * 4. Timer Callbacks (setTimeout) (Timers Phase / Macrotask Queue)
 *
 * Wrapped inside setImmediate() so the demo starts from a clean macrotask tick
 * (in Pure ESM, top-level module evaluation runs inside a Promise microtask).
 */
export function runEventLoopDemo() {
  const logs = [];

  function runSyncStart() {
    console.log("Start (Synchronous)");
    logs.push("Start (Synchronous)");
  }

  function runTimerCallback(done) {
    setTimeout(() => {
      console.log("Timeout Callback (0ms Timer)");
      logs.push("Timeout Callback (0ms Timer)");
      done(logs);
    }, 0);
  }

  function runPromiseTask() {
    Promise.resolve().then(() => {
      console.log("Promise.then (Microtask)");
      logs.push("Promise.then (Microtask)");
    });
  }

  function runNextTickTask() {
    process.nextTick(() => {
      console.log("process.nextTick (Microtask)");
      logs.push("process.nextTick (Microtask)");
    });
  }

  function runSyncEnd() {
    console.log("End (Synchronous)");
    logs.push("End (Synchronous)");
  }

  // Run inside a fresh macrotask tick so nextTick vs Promise priority is canonical
  return new Promise((resolve) => {
    setImmediate(() => {
      runSyncStart();
      runTimerCallback(resolve);
      runPromiseTask();
      runNextTickTask();
      runSyncEnd();
    });
  });
}

/**
 * TODO(student): Look at the 5 helper functions called inside runEventLoopDemo() above.
 * In what exact order will their console.log messages print?
 * Return the array of 5 strings in the exact execution order!
 */
export function getExpectedEventLoopOrder() {
  return [];
}

// Run directly in terminal: node src/demos/event-loop-order.js
const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));
if (isDirectRun) {
  console.log("[S03] Real Node.js Event Loop execution order (5 steps):");
  await runEventLoopDemo();
}
