import express from "express";
import { AuthService } from "./modules/auth/auth.service.js";
import { createAuthRouter, createWebhookRouter } from "./modules/auth/auth.routes.js";
import { createWorkspaceRouter } from "./modules/workspaces/workspace.routes.js";
import { WorkspaceRepository } from "./modules/workspaces/workspace.repository.js";
import { createUploadRouter } from "./modules/uploads/upload.routes.js";
import { createTaskRouter } from "./modules/tasks/task.routes.js";
import { TaskRepository } from "./modules/tasks/task.repository.js";
import { AppEventBus, APP_EVENTS } from "./utils/event-bus.js";

const DEFAULT_WORKSPACES = [
  { id: "ws_1", name: "Manager A Workspace", ownerId: "user_A" },
  { id: "ws_2", name: "Manager B Workspace", ownerId: "user_B" },
];

const SEED_TASKS = Array.from({ length: 25 }, (_, i) => ({
  id: `task_${i + 1}`,
  workspaceId: i % 2 === 0 ? "65f1a2b3c4d5e6f7a8b9c0d1" : "65f1a2b3c4d5e6f7a8b9c0d2",
  title: `Task #${String(i + 1).padStart(2, "0")}`,
  priority: (i % 5) + 1,
  status: i % 3 === 0 ? "TODO" : i % 3 === 1 ? "IN_PROGRESS" : "DONE",
  createdAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
}));

export function createApp(initialTasksOrOptions = SEED_TASKS) {
  const isArray = Array.isArray(initialTasksOrOptions);
  const options = isArray ? {} : initialTasksOrOptions || {};

  const initialTasks = isArray
    ? initialTasksOrOptions
    : options.initialTasks || SEED_TASKS;
  const initialWorkspaces = options.initialWorkspaces || DEFAULT_WORKSPACES;
  const jwtSecret = options.jwtSecret || "taskhub_s11_jwt_secret";
  const eventBus = options.eventBus || new AppEventBus();
  const authService =
    options.authService || new AuthService(jwtSecret, undefined, undefined, undefined, eventBus);
  const taskRepo = options.taskRepo || new TaskRepository(initialTasks);
  const workspaceRepo = options.workspaceRepo || new WorkspaceRepository(initialWorkspaces);

  const app = express();
  app.eventBus = eventBus;
  app.locals.isShuttingDown = false;
  app.setShuttingDown = (value) => {
    app.locals.isShuttingDown = Boolean(value);
  };
  app.triggerShutdown = options.onShutdown || null;

  app.use(express.json());

  // Global HTTP API Event Observer: emits `http.request.completed` for every API call
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      eventBus.emit(APP_EVENTS.HTTP_REQUEST_COMPLETED, {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        userId: req.user?.userId || req.user?.sub || null,
      });
    });
    return next();
  });

  // S11: Liveness & Readiness Probes (used by Docker / Kubernetes / Load Balancers)
  app.get("/health", (_req, res) => {
    eventBus.emit("health", {});    
    return res.status(200).json({
      success: true,
      status: "ok",
      uptime: Math.round(process.uptime()),
    });
  });

  app.get("/ready", (_req, res) => {
    if (app.locals.isShuttingDown) {
      return res.status(503).json({
        success: false,
        status: "draining",
        errorCode: "SERVICE_UNAVAILABLE",
        message: "Server is shutting down and not accepting new traffic",
      });
    }
    return res.status(200).json({
      success: true,
      status: "ready",
    });
  });

  // S11: Reject new API traffic during graceful shutdown & hint keep-alive clients to close
  app.use("/api", (_req, res, next) => {
    if (app.locals.isShuttingDown) {
      res.setHeader("Connection", "close");
      return res.status(503).json({
        success: false,
        errorCode: "SERVICE_UNAVAILABLE",
        message: "Server is draining in-flight requests",
      });
    }
    return next();
  });

  // Serve files saved via POST /api/v1/uploads/disk publicly at GET /uploads/<storedFilename>
  app.use("/uploads", express.static("uploads"));

  // S09–S11 Clean Architecture Modules (Auth, Webhooks, Workspaces + nested Tasks, Uploads, Paginated Tasks)
  app.use("/api/v1/auth", createAuthRouter(authService));
  app.use("/api/v1/webhooks", createWebhookRouter(authService));
  app.use(
    "/api/v1/workspaces",
    createWorkspaceRouter({
      jwtSecret: authService.jwtSecret,
      workspaceRepo,
      taskRepo,
      eventBus,
    })
  );
  app.use("/api/v1/uploads", createUploadRouter(authService.jwtSecret, eventBus));
  app.use(
    "/api/v1/tasks",
    createTaskRouter({ jwtSecret: authService.jwtSecret, taskRepo, eventBus, publicRead: true })
  );

  // S11 Live Demo Endpoints: simulate an in-flight slow request + trigger graceful shutdown from Postman
  app.get("/api/v1/demo/slow", async (req, res) => {
    const parsedDelay = Number.parseInt(req.query.delayMs, 10);
    const delayMs = Number.isFinite(parsedDelay) && parsedDelay > 0 ? Math.min(30_000, parsedDelay) : 15_000;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return res.status(200).json({
      success: true,
      message: `In-flight request finished cleanly after ${delayMs}ms`,
      data: { delayMs },
    });
  });

  app.post("/api/v1/demo/archive-logs", async (_req, res, next) => {
    try {
      const data = await eventBus.archiveLogs();
      return res.status(200).json({
        success: true,
        message: "Audit logs compressed via stream.pipeline() + Gzip",
        data,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/v1/demo/shutdown", (_req, res) => {
    app.setShuttingDown(true);
    res.setHeader("Connection", "close");
    res.status(202).json({
      success: true,
      status: "draining",
      message:
        "Graceful shutdown initiated. Active in-flight requests will finish; new /api requests will return 503.",
    });

    if (typeof app.triggerShutdown === "function") {
      setImmediate(() => app.triggerShutdown("HTTP_DEMO"));
    }
  });

  app.get("/api/v1/slow", async (_req, res) => {
    await new Promise((r) => setTimeout(r, 5000));
    res.status(200).json({ success: true, message: "Finished before shutdown!" });
  });

  app.use((err, req, res, _next) => {
    const statusCode = err?.code === "LIMIT_FILE_SIZE" ? 413 : err.statusCode || 500;
    const errorCode =
      err?.code === "LIMIT_FILE_SIZE" ? "LIMIT_FILE_SIZE" : err.errorCode || "INTERNAL_ERROR";
    const message =
      err?.code === "LIMIT_FILE_SIZE"
        ? "File exceeds the 5MB maximum upload limit"
        : err.message || "Internal Server Error";

    eventBus.emit(APP_EVENTS.HTTP_ERROR, {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      errorCode,
      message,
    });

    return res.status(statusCode).json({
      success: false,
      errorCode,
      message,
    });
  });

  return app;
}
