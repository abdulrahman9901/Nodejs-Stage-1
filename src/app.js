import express from "express";
import { AuthService } from "./modules/auth/auth.service.js";
import {
  authenticate,
  authorizeRoles,
  verifyWebhookHmac,
} from "./middlewares/auth-guards.js";

function getCookie(req, name) {
  const header = req.headers?.cookie || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export function createApp(authService = new AuthService()) {
  const app = express();
  app.use(express.json());

  app.post("/api/v1/auth/register", async (req, res, next) => {
    try {
      const user = await authService.register(req.body || {});
      return res.status(201).json({
        success: true,
        message: "User registered",
        data: user,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/v1/auth/login", async (req, res, next) => {
    try {
      const { accessToken, refreshToken, user } = await authService.login(req.body || {});
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      return res.status(200).json({
        success: true,
        message: "Login successful",
        data: { accessToken, user },
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/v1/auth/refresh", (req, res, next) => {
    try {
      const token = getCookie(req, "refreshToken") || req.body?.refreshToken || "";
      const result = authService.refresh(token);
      return res.status(200).json({
        success: true,
        message: "Access token refreshed",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/v1/auth/logout", (req, res) => {
    const token = getCookie(req, "refreshToken") || req.body?.refreshToken || "";
    authService.logout(token);
    res.clearCookie("refreshToken");
    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  });

  app.get("/api/v1/auth/me", authenticate(authService.jwtSecret), (req, res) => {
    return res.status(200).json({
      success: true,
      message: "Current user fetched",
      data: req.user,
    });
  });

  // RBAC: Authentication (401) -> Role-Based Authorization (403)
  app.get(
    "/api/v1/auth/users",
    authenticate(authService.jwtSecret),
    authorizeRoles("ADMIN", "MANAGER"),
    (_req, res) => {
      return res.status(200).json({
        success: true,
        message: "Users fetched",
        data: authService.listUsers(),
      });
    }
  );

  // HMAC-SHA256 Webhook Integrity Verification (X-TaskHub-Signature)
  app.post(
    "/api/v1/webhooks/tasks",
    verifyWebhookHmac(authService.webhookSecret),
    (req, res) => {
      return res.status(200).json({
        success: true,
        message: "Webhook verified",
        data: {
          event: req.body?.event || "unknown",
          received: true,
        },
      });
    }
  );

  app.use((err, _req, res, _next) => {
    return res.status(err.statusCode || 500).json({
      success: false,
      errorCode: err.errorCode || "INTERNAL_ERROR",
      message: err.message || "Internal Server Error",
    });
  });

  return app;
}
