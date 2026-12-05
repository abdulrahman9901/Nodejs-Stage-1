import express from "express";
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeadersMiddleware,
} from "./middlewares/security-hardening.js";
import { RefreshTokenService } from "./modules/auth/refresh-token-service.js";
import {
  createTransactionalStore,
  onboardWorkspaceAtomically,
  TtlCache,
} from "./modules/workspaces/workspace-onboarding.js";

export function createApp({
  allowedOrigins = ["https://app.taskhub.dev"],
  authMaxRequests = 3,
  authWindowMs = 60_000,
} = {}) {
  const app = express();
  const refreshService = new RefreshTokenService();
  const db = createTransactionalStore();
  const cache = new TtlCache();

  // Hide Express server fingerprint and enforce perimeter security headers + strict CORS
  app.disable("x-powered-by");
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware(allowedOrigins));
  app.use(express.json({ limit: "64kb" }));

  const authLimiter = createRateLimiter({
    windowMs: authWindowMs,
    maxRequests: authMaxRequests,
  });

  app.post("/api/v1/auth/login", authLimiter, (req, res) => {
    const userId = req.body?.userId || "user_1";
    const pair = refreshService.issueTokenPair(userId);
    return res.status(200).json({
      success: true,
      data: pair,
    });
  });

  app.post("/api/v1/auth/refresh", authLimiter, (req, res, next) => {
    try {
      const pair = refreshService.rotateRefreshToken(req.body?.refreshToken);
      return res.status(200).json({
        success: true,
        data: pair,
      });
    } catch (err) {
      return next(err);
    }
  });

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

  // Centralized 4-argument Express error handler
  app.use((err, _req, res, _next) => {
    return res.status(err.statusCode || 500).json({
      success: false,
      errorCode: err.errorCode || "INTERNAL_ERROR",
      message: err.message || "Unexpected server error",
    });
  });

  app.locals.services = { refreshService, db, cache };
  return app;
}
