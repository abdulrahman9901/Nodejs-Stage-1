import express from "express";
import { AuthService } from "./modules/auth/auth.service.js";
import { createAuthRouter, createWebhookRouter } from "./modules/auth/auth.routes.js";
import { createTaskRouter } from "./modules/tasks/task.routes.js";

export function createApp(authService = new AuthService()) {
  const app = express();
  app.use(express.json());

  app.use("/api/v1/auth", createAuthRouter(authService));
  app.use("/api/v1/webhooks", createWebhookRouter(authService));
  app.use("/api/v1/workspaces/:workspaceId/tasks", createTaskRouter(authService.jwtSecret));

  app.use((err, _req, res, _next) => {
    return res.status(err.statusCode || 500).json({
      success: false,
      errorCode: err.errorCode || "INTERNAL_ERROR",
      message: err.message || "Internal Server Error",
    });
  });

  return app;
}
