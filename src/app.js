import express from "express";
import multer from "multer";
import { AuthService } from "./modules/auth/auth.service.js";
import { createAuthRouter, createWebhookRouter } from "./modules/auth/auth.routes.js";
import { createTaskRouter } from "./modules/tasks/task.routes.js";
import { runPaginatedQuery } from "./modules/tasks/query-engine.js";
import {
  authenticate,
  requireRoles,
  canDeleteWorkspace,
  validateUploadFile,
  buildSafeUploadFilename,
} from "./middlewares/security-guards.js";

const DEFAULT_WORKSPACES = [
  { id: "ws_1", name: "Manager A Workspace", ownerId: "user_A" },
  { id: "ws_2", name: "Manager B Workspace", ownerId: "user_B" },
];

const SEED_TASKS = Array.from({ length: 25 }, (_, i) => ({
  id: `task_${i + 1}`,
  title: `Task #${String(i + 1).padStart(2, "0")}`,
  priority: (i % 5) + 1,
  status: i % 2 === 0 ? "TODO" : "DONE",
  createdAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
}));

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

function parseUploadBody(req, res, next) {
  if (req.is("multipart/form-data")) {
    return upload.single("file")(req, res, next);
  }
  return next();
}

export function createApp(initialTasksOrOptions = SEED_TASKS) {
  const isArray = Array.isArray(initialTasksOrOptions);
  const initialTasks = isArray
    ? initialTasksOrOptions
    : initialTasksOrOptions.initialTasks || SEED_TASKS;
  const jwtSecret = isArray
    ? "taskhub_s11_jwt_secret"
    : initialTasksOrOptions.jwtSecret || "taskhub_s11_jwt_secret";
  const authService = isArray
    ? new AuthService({ jwtSecret })
    : initialTasksOrOptions.authService || new AuthService({ jwtSecret });

  const app = express();
  const tasks = initialTasks.map((t) => ({ ...t }));
  const workspaces = DEFAULT_WORKSPACES.map((w) => ({ ...w }));

  app.use(express.json());

  // S09 Clean Architecture Auth, Webhooks & Workspace Task Routes
  app.use("/api/v1/auth", createAuthRouter(authService));
  app.use("/api/v1/webhooks", createWebhookRouter(authService));
  app.use("/api/v1/workspaces/:workspaceId/tasks", createTaskRouter(authService.jwtSecret));

  // S10 RBAC + IDOR Workspace Delete & Hardened File Uploads
  app.delete(
    "/api/v1/workspaces/:id",
    authenticate(jwtSecret),
    requireRoles("ADMIN", "MANAGER"),
    (req, res) => {
      const idx = workspaces.findIndex((w) => w.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({
          success: false,
          errorCode: "NOT_FOUND",
          message: "Workspace not found",
        });
      }
      if (!canDeleteWorkspace(workspaces[idx], req.user)) {
        return res.status(403).json({
          success: false,
          errorCode: "IDOR_FORBIDDEN",
          message: "You do not own this workspace",
        });
      }
      workspaces.splice(idx, 1);
      return res.status(204).end();
    }
  );

  app.post("/api/v1/uploads", authenticate(jwtSecret), parseUploadBody, (req, res) => {
    const fileInfo = req.file
      ? { originalName: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size }
      : {
          originalName: req.body?.originalName || "file.bin",
          mimetype: req.body?.mimetype || "",
          size: req.body?.size || 0,
        };
    const validation = validateUploadFile({ mimetype: fileInfo.mimetype, size: fileInfo.size });
    if (!validation.ok) {
      return res.status(validation.statusCode).json({
        success: false,
        errorCode: validation.errorCode,
        message: "File upload rejected by security policy",
      });
    }
    return res.status(201).json({
      success: true,
      message: "File upload validated",
      data: {
        storedFilename: buildSafeUploadFilename(fileInfo.originalName),
        mimetype: fileInfo.mimetype,
        size: fileInfo.size,
      },
    });
  });

  // S11: Paginated Task Query Engine
  app.get("/api/v1/tasks", async (req, res, next) => {
    try {
      const statusFilter = req.query.status;
      const filtered = statusFilter
        ? tasks.filter((t) => t.status === statusFilter)
        : tasks;

      const result = await runPaginatedQuery(
        async ({ skip, take, sortBy, order }) => {
          const sorted = [...filtered].sort((a, b) => {
            if (a[sortBy] < b[sortBy]) return order === "asc" ? -1 : 1;
            if (a[sortBy] > b[sortBy]) return order === "asc" ? 1 : -1;
            return 0;
          });
          return sorted.slice(skip, skip + take);
        },
        async () => filtered.length,
        req.query
      );

      return res.status(200).json({
        success: true,
        message: "Tasks fetched",
        data: result.items,
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        errorCode: "LIMIT_FILE_SIZE",
        message: "File exceeds the 5MB maximum upload limit",
      });
    }
    return res.status(err.statusCode || 500).json({
      success: false,
      errorCode: err.errorCode || "INTERNAL_ERROR",
      message: err.message || "Internal Server Error",
    });
  });

  return app;
}
