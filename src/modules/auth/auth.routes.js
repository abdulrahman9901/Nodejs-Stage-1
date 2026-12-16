import { Router } from "express";
import { AuthService } from "./auth.service.js";
import { AuthController } from "./auth.controller.js";
import {
  authenticate,
  authorizeRoles,
  verifyWebhookHmac,
} from "../../middlewares/auth-guards.js";
import { validate, registerSchema } from "../../middlewares/validate.js";

/**
 * Composition root for the Auth module:
 * UserRepository -> AuthService -> AuthController -> Express Router
 */
export function createAuthRouter(authService = new AuthService()) {
  const controller = new AuthController(authService);
  const router = Router();

  // TODO(student): Add validate(registerSchema) before controller.register
  void validate;
  void registerSchema;
  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", authenticate(authService.jwtSecret), controller.me);
  router.get(
    "/users",
    authenticate(authService.jwtSecret),
    authorizeRoles("ADMIN", "MANAGER"),
    controller.listUsers
  );

  return router;
}

export function createWebhookRouter(authService = new AuthService()) {
  const controller = new AuthController(authService);
  const router = Router();

  router.post(
    "/tasks",
    verifyWebhookHmac(authService.webhookSecret),
    controller.handleTaskWebhook
  );

  return router;
}
