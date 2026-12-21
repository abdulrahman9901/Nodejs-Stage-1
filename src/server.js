import path from "node:path";
import { createApp } from "./app.js";
import { serverConfig } from "./config/server-config.js";
import { getPrismaClient } from "./config/prisma-singleton.js";
import { createGracefulShutdown } from "./utils/graceful-shutdown.js";
import { AppEventBus, APP_EVENTS } from "./utils/event-bus.js";

const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isDirectRun) {
  // Stream all domain, stdin & lifecycle events to logs/events.ndjson (NDJSON)
  const logFilePath = path.resolve(process.cwd(), "logs", "events.ndjson");
  const eventBus = new AppEventBus({ logFilePath });
  const app = createApp({ eventBus });

  // `app.listen(...)` returns the running Node `http.Server` instance
  const server = app.listen(serverConfig.port, serverConfig.host, () => {
    console.log(
      `[BOOT] ${serverConfig.appName} (Express) listening on http://${serverConfig.host}:${serverConfig.port}`
    );
    console.log(`[LOGS] Streaming EventEmitter audit logs to ${logFilePath}`);
    console.log(
      `[STDIN] Type a note + Enter to log it, "archive" to Gzip logs via pipeline(), or "shutdown" to drain.`
    );
  });

  // Wire Graceful Shutdown: flip `/ready` to 503 -> emit lifecycle events -> drain HTTP -> disconnect DB -> flush log stream
  const prisma = process.env.DATABASE_URL ? getPrismaClient() : null;
  const shutdown = createGracefulShutdown({
    server,
    prisma,
    eventBus,
    timeoutMs: 10_000,
    onStateChange: (state) => {
      console.log(`[SHUTDOWN] State changed to: ${state}`);
      app.setShuttingDown(true);
    },
    onForceExit: (signal) => {
      console.error(`[SHUTDOWN] Drain timed out on ${signal}; forcing process exit`);
      process.exit(1);
    },
  });

  const handleSignal = async (signal) => {
    console.log(`[SHUTDOWN] Received ${signal}. Starting graceful drain...`);
    process.stdin.pause();
    const result = await shutdown(signal);
    if (result.executed && !result.forced) {
      console.log(`[SHUTDOWN] Clean shutdown completed for ${signal}. Logs flushed.`);
      process.exit(0);
    }
  };

  // Allow POST /api/v1/demo/shutdown (Postman demo) to trigger the exact same graceful shutdown flow
  app.triggerShutdown = (signal) => handleSignal(signal);

  // Interactive process.stdin listener -> emits CONSOLE_INPUT to EventBus (written to logs/events.ndjson)
  process.stdin.setEncoding("utf-8");
  process.stdin.on("data", async (chunk) => {
    const message = chunk.trim();
    if (!message) return;

    eventBus.emit(APP_EVENTS.CONSOLE_INPUT, { message });
    console.log(`[STDIN -> LOG] Recorded: "${message}"`);

    if (message.toLowerCase() === "archive") {
      const { archivePath } = await eventBus.archiveLogs();
      console.log(`[PIPELINE] Compressed audit logs -> ${archivePath}`);
    } else if (message.toLowerCase() === "shutdown") {
      handleSignal("STDIN");
    }
  });

  process.on("SIGTERM", () => handleSignal("SIGTERM")); // Sent by Docker / Kubernetes / Cloud on deploy
  process.on("SIGINT", () => handleSignal("SIGINT"));   // Sent when you press Ctrl + C in the terminal
}
