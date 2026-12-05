import express from "express";
import { serverConfig } from "./config/server-config.js";
import { requestContextMiddleware } from "./middlewares/request-context.js";
import { globalErrorHandler } from "./middlewares/error-handler.js";
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeadersMiddleware,
} from "./middlewares/security-hardening.js";
import { RefreshTokenService } from "./modules/auth/refresh-token-service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createWorkspaceRouter } from "./modules/workspaces/workspace.routes.js";
import {
  createTransactionalStore,
  onboardWorkspaceAtomically,
  TtlCache,
} from "./modules/workspaces/workspace-onboarding.js";
import { AppError } from "./utils/app-error.js";

export function createApp({
  allowedOrigins = ["https://app.taskhub.dev"],
  authMaxRequests = 3,
  authWindowMs = 60_000,
  workspaceRepo,
} = {}) {
  const app = express();
  const refreshService = new RefreshTokenService();
  const db = createTransactionalStore();
  const cache = new TtlCache();

  // Hide Express server fingerprint and enforce perimeter security headers + strict CORS
  app.disable("x-powered-by");
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware(allowedOrigins));
  app.use(requestContextMiddleware);
  app.use(express.json({ limit: "64kb" }));

  const authLimiter = createRateLimiter({
    windowMs: authWindowMs,
    maxRequests: authMaxRequests,
  });

  app.get("/api/v1/health", (req, res) => {
    return res.status(200).json({
      success: true,
      message: `${serverConfig.appName} (Production Hardened) is running`,
      data: {
        status: "UP",
        version: serverConfig.version,
        requestId: req.requestId,
      },
    });
  });

  app.use("/api/v1/auth", createAuthRouter({ authLimiter, refreshService }));

  app.post("/api/v1/workspaces/onboard", async (req, res, next) => {
    try {
      const result = await onboardWorkspaceAtomically(db, req.body);
      // Write-through invalidation prevents stale cached dashboard stats
      cache.invalidate("workspaces:stats");
      return res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get("/api/v1/workspaces/stats", async (_req, res, next) => {
    try {
      const { value, cacheHit } = await cache.getOrSet("workspaces:stats", 30_000, async () => ({
        totalWorkspaces: db.state.workspaces.length,
        totalMembers: db.state.memberships.length,
      }));
      res.setHeader("X-Cache", cacheHit ? "HIT" : "MISS");
      return res.status(200).json({
        success: true,
        data: value,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.use("/api/v1/workspaces", createWorkspaceRouter(workspaceRepo));

  app.use((req, _res, next) => {
    return next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, "NOT_FOUND"));
  });

  app.use(globalErrorHandler);

  app.locals.services = { refreshService, db, cache };
  return app;
}
