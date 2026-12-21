import { createApp } from "./app.js";
import { serverConfig } from "./config/server-config.js";
import { getPrismaClient } from "./config/prisma-singleton.js";
import { createGracefulShutdown } from "./utils/graceful-shutdown.js";

const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isDirectRun) {
  const app = createApp();

  // `app.listen(...)` returns the running Node `http.Server` instance
  const server = app.listen(serverConfig.port, serverConfig.host, () => {
    console.log(
      `[BOOT] ${serverConfig.appName} (Express) listening on http://${serverConfig.host}:${serverConfig.port}`
    );
  });

  // Wire Graceful Shutdown: flip `/ready` to 503 -> drain HTTP -> disconnect DB -> safety timeout
  const prisma = process.env.DATABASE_URL ? getPrismaClient() : null;
  const shutdown = createGracefulShutdown({
    server,
    prisma,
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
    const result = await shutdown(signal);
    if (result.executed && !result.forced) {
      console.log(`[SHUTDOWN] Clean shutdown completed for ${signal}.`);
      process.exit(0);
    }
  };

  process.on("SIGTERM", () => handleSignal("SIGTERM")); // Sent by Docker / Kubernetes / Cloud on deploy
  process.on("SIGINT", () => handleSignal("SIGINT"));   // Sent when you press Ctrl + C in the terminal
}
